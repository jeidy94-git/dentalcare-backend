/**
 * Servicio de Roles (spec 001-roles-permisos · HU-01 a HU-10).
 *
 * Reglas:
 *  RN-01 Los roles base (ADMINISTRADOR, RECEPCIONISTA, ESPECIALISTA, PACIENTE) no se eliminan ni se inactivan.
 *  RN-02 Todo rol tiene al menos un permiso y su nombre es único.
 *  RN-03 Al inactivar un rol se inactivan sus usuarios; no se elimina un rol con usuarios activos.
 */

const db = require('../config/database');
const Rol = require('../models/Rol');
const Permiso = require('../models/Permiso');
const ErrorNegocio = require('../utils/ErrorNegocio');
const { Validador, paginar, limpio } = require('../utils/validacion');

const ROLES_BASE = ['ADMINISTRADOR', 'RECEPCIONISTA', 'ESPECIALISTA', 'PACIENTE'];
const ESTADOS = ['ACTIVO', 'INACTIVO'];

class RolService {
    // ------------------------------------------------------------------ consultas

    /** Lista paginada; filtros: { q, estado, page, limit } (FR-006, FR-008). */
    async listar(filtros = {}) {
        const { page, limit, offset } = paginar(filtros);
        const condiciones = [];
        const parametros = [];

        if (filtros.q) {
            condiciones.push('r.nombre_rol LIKE ?');
            parametros.push(`%${filtros.q}%`);
        }
        if (filtros.estado) {
            condiciones.push('r.estado = ?');
            parametros.push(String(filtros.estado).toUpperCase());
        }
        const where = condiciones.length ? `WHERE ${condiciones.join(' AND ')}` : '';

        const [{ total }] = await db.ejecutarConsulta(`SELECT COUNT(*) AS total FROM ROL r ${where}`, parametros);
        const filas = await db.ejecutarConsulta(
            `SELECT r.*,
                    (SELECT COUNT(*) FROM USUARIO u WHERE u.id_rol = r.id_rol) AS total_usuarios
               FROM ROL r ${where}
              ORDER BY r.nombre_rol
              LIMIT ? OFFSET ?`,
            [...parametros, limit, offset]
        );

        return {
            data: filas.map((f) => ({
                ...Rol.fromRow(f).toJSON(),
                esBase: ROLES_BASE.includes(f.nombre_rol),
                totalUsuarios: Number(f.total_usuarios),
            })),
            meta: { page, limit, total: Number(total) },
        };
    }

    async obtenerPorId(idRol) {
        const filas = await db.ejecutarConsulta('SELECT * FROM ROL WHERE id_rol = ?', [idRol]);
        if (filas.length === 0) {
            throw new ErrorNegocio(404, 'ROL_NO_EXISTE', `No existe el rol ${idRol}`);
        }
        return Rol.fromRow(filas[0]);
    }

    /** Detalle: datos del rol, permisos y usuarios asociados (FR-007). */
    async obtenerDetalle(idRol) {
        const rol = await this.obtenerPorId(idRol);
        const permisos = await this.listarPermisos(idRol);
        const usuarios = await db.ejecutarConsulta(
            'SELECT id_usuario, email, estado FROM USUARIO WHERE id_rol = ? ORDER BY email',
            [idRol]
        );
        return {
            ...rol.toJSON(),
            esBase: ROLES_BASE.includes(rol.nombreRol),
            permisos,
            usuarios: usuarios.map((u) => ({ idUsuario: u.id_usuario, email: u.email, estado: u.estado })),
        };
    }

    /** Permisos asociados a un rol (FR-018). */
    async listarPermisos(idRol) {
        await this.obtenerPorId(idRol);
        const filas = await db.ejecutarConsulta(
            `SELECT p.*
               FROM ROL_PERMISO rp
               JOIN PERMISO p ON p.id_permiso = rp.id_permiso
              WHERE rp.id_rol = ?
              ORDER BY p.nombre_permiso`,
            [idRol]
        );
        return filas.map((f) => Permiso.fromRow(f));
    }

    // ------------------------------------------------------------------ escritura

    /** Crea un rol con sus permisos (HU-01). datos: { nombreRol, descripcion, permisos: [ids] } */
    async crear(datos) {
        const nombre = this.#validarDatos(datos);
        const permisos = this.#validarListaPermisos(datos.permisos);
        await this.#validarNombreUnico(nombre);
        await this.#validarPermisosExisten(permisos);

        const idRol = await db.transaccion(async (tx) => {
            const r = await tx.ejecutarConsulta(
                'INSERT INTO ROL (nombre_rol, descripcion, estado) VALUES (?, ?, ?)',
                [nombre, limpio(datos.descripcion), 'ACTIVO']
            );
            for (const idPermiso of permisos) {
                await tx.ejecutarConsulta('INSERT INTO ROL_PERMISO (id_rol, id_permiso) VALUES (?, ?)', [r.insertId, idPermiso]);
            }
            return r.insertId;
        });

        return this.obtenerDetalle(idRol);
    }

    /** Edita nombre, descripción y (opcional) la lista completa de permisos (HU-02). */
    async actualizar(idRol, datos) {
        const actual = await this.obtenerPorId(idRol);
        if (actual.estado !== 'ACTIVO') {
            throw new ErrorNegocio(409, 'ROL_INACTIVO', 'No se puede editar un rol inactivo');
        }
        const nuevos = {
            nombreRol: datos.nombreRol ?? actual.nombreRol,
            descripcion: datos.descripcion !== undefined ? datos.descripcion : actual.descripcion,
        };
        const nombre = this.#validarDatos(nuevos);

        if (ROLES_BASE.includes(actual.nombreRol) && nombre !== actual.nombreRol) {
            throw new ErrorNegocio(409, 'ROL_BASE', 'No se puede cambiar el nombre de un rol base');
        }
        await this.#validarNombreUnico(nombre, idRol);

        let permisos = null;
        if (datos.permisos !== undefined) {
            permisos = this.#validarListaPermisos(datos.permisos);
            await this.#validarPermisosExisten(permisos);
        }

        await db.transaccion(async (tx) => {
            await tx.ejecutarConsulta('UPDATE ROL SET nombre_rol = ?, descripcion = ? WHERE id_rol = ?',
                [nombre, limpio(nuevos.descripcion), idRol]);
            if (permisos) {
                await tx.ejecutarConsulta('DELETE FROM ROL_PERMISO WHERE id_rol = ?', [idRol]);
                for (const idPermiso of permisos) {
                    await tx.ejecutarConsulta('INSERT INTO ROL_PERMISO (id_rol, id_permiso) VALUES (?, ?)', [idRol, idPermiso]);
                }
            }
        });

        return this.obtenerDetalle(idRol);
    }

    /** Cuántos usuarios activos quedarían inactivos si se inactiva el rol (FR-010, para confirmar). */
    async contarUsuariosActivos(idRol) {
        await this.obtenerPorId(idRol);
        const [{ total }] = await db.ejecutarConsulta(
            "SELECT COUNT(*) AS total FROM USUARIO WHERE id_rol = ? AND estado = 'ACTIVO'",
            [idRol]
        );
        return Number(total);
    }

    /**
     * Cambia el estado del rol (HU-06). Al inactivarlo, también inactiva sus usuarios (RN-03).
     * Devuelve el rol y cuántos usuarios se inactivaron.
     */
    async cambiarEstado(idRol, estado) {
        const nuevo = String(estado || '').toUpperCase();
        new Validador().enLista('estado', nuevo, ESTADOS).validar();

        const actual = await this.obtenerPorId(idRol);
        if (ROLES_BASE.includes(actual.nombreRol) && nuevo === 'INACTIVO') {
            throw new ErrorNegocio(409, 'ROL_BASE', 'No se puede inactivar un rol base');
        }
        if (actual.estado === nuevo) {
            throw new ErrorNegocio(409, 'MISMO_ESTADO', `El rol ya está ${nuevo.toLowerCase()}`);
        }

        const usuariosInactivados = await db.transaccion(async (tx) => {
            await tx.ejecutarConsulta('UPDATE ROL SET estado = ? WHERE id_rol = ?', [nuevo, idRol]);
            if (nuevo === 'INACTIVO') {
                const r = await tx.ejecutarConsulta(
                    "UPDATE USUARIO SET estado = 'INACTIVO' WHERE id_rol = ? AND estado = 'ACTIVO'",
                    [idRol]
                );
                return r.affectedRows;
            }
            return 0;
        });

        return { rol: await this.obtenerPorId(idRol), usuariosInactivados };
    }

    /** Elimina un rol que no es base y no tiene usuarios activos (HU-07, FR-012, FR-013). */
    async eliminar(idRol) {
        const actual = await this.obtenerPorId(idRol);
        if (ROLES_BASE.includes(actual.nombreRol)) {
            throw new ErrorNegocio(409, 'ROL_BASE', 'No se puede eliminar un rol base');
        }
        const [{ total }] = await db.ejecutarConsulta('SELECT COUNT(*) AS total FROM USUARIO WHERE id_rol = ?', [idRol]);
        if (Number(total) > 0) {
            // USUARIO.id_rol es obligatorio: no se puede borrar el rol mientras tenga usuarios.
            throw new ErrorNegocio(409, 'ROL_CON_USUARIOS',
                `El rol tiene ${total} usuario(s) asociado(s); reasígnelos antes de eliminarlo`);
        }
        await db.ejecutarConsulta('DELETE FROM ROL WHERE id_rol = ?', [idRol]); // ROL_PERMISO se borra en cascada
        return true;
    }

    /** Agrega permisos a un rol sin quitar los que ya tiene (HU-08). */
    async asignarPermisos(idRol, permisos) {
        await this.obtenerPorId(idRol);
        const lista = this.#validarListaPermisos(permisos);
        await this.#validarPermisosExisten(lista);

        await db.transaccion(async (tx) => {
            for (const idPermiso of lista) {
                await tx.ejecutarConsulta('INSERT IGNORE INTO ROL_PERMISO (id_rol, id_permiso) VALUES (?, ?)', [idRol, idPermiso]);
            }
        });
        return this.listarPermisos(idRol);
    }

    /** Quita un permiso de un rol, nunca el último (HU-09, FR-017). */
    async quitarPermiso(idRol, idPermiso) {
        const actuales = await this.listarPermisos(idRol);
        if (!actuales.some((p) => p.idPermiso === Number(idPermiso))) {
            throw new ErrorNegocio(404, 'PERMISO_NO_ASIGNADO', 'El rol no tiene ese permiso');
        }
        if (actuales.length === 1) {
            throw new ErrorNegocio(409, 'ULTIMO_PERMISO', 'Un rol debe tener al menos un permiso');
        }
        await db.ejecutarConsulta('DELETE FROM ROL_PERMISO WHERE id_rol = ? AND id_permiso = ?', [idRol, idPermiso]);
        return this.listarPermisos(idRol);
    }

    /** Busca el id de un rol por su nombre (lo usan usuarios, especialistas y registro de pacientes). */
    async idPorNombre(nombreRol) {
        const filas = await db.ejecutarConsulta('SELECT id_rol, estado FROM ROL WHERE nombre_rol = ?', [nombreRol]);
        if (filas.length === 0) {
            throw new ErrorNegocio(500, 'ROL_BASE_FALTANTE', `No existe el rol ${nombreRol} en la base de datos`);
        }
        return filas[0].id_rol;
    }

    // ------------------------------------------------------------------ validaciones

    #validarDatos(datos) {
        new Validador()
            .texto('nombreRol', datos.nombreRol, { min: 3, max: 40 })
            .texto('descripcion', datos.descripcion, { obligatorio: false, max: 120 })
            .validar();
        return String(datos.nombreRol).trim().toUpperCase();
    }

    #validarListaPermisos(permisos) {
        if (!Array.isArray(permisos) || permisos.length === 0) {
            throw new ErrorNegocio(422, 'VALIDACION', 'Hay campos inválidos', { permisos: 'Seleccione al menos un permiso' });
        }
        const ids = [...new Set(permisos.map(Number))];
        if (ids.some((id) => !Number.isInteger(id) || id <= 0)) {
            throw new ErrorNegocio(422, 'VALIDACION', 'Hay campos inválidos', { permisos: 'Ids de permiso inválidos' });
        }
        return ids;
    }

    async #validarPermisosExisten(ids) {
        const filas = await db.ejecutarConsulta('SELECT id_permiso FROM PERMISO WHERE id_permiso IN (?)', [ids]);
        if (filas.length !== ids.length) {
            const existentes = filas.map((f) => f.id_permiso);
            const faltan = ids.filter((id) => !existentes.includes(id));
            throw new ErrorNegocio(422, 'PERMISO_NO_EXISTE', `No existen los permisos: ${faltan.join(', ')}`,
                { permisos: 'Hay permisos que no existen' });
        }
    }

    async #validarNombreUnico(nombre, idExcluir = 0) {
        const filas = await db.ejecutarConsulta(
            'SELECT id_rol FROM ROL WHERE nombre_rol = ? AND id_rol <> ?', [nombre, idExcluir]);
        if (filas.length > 0) {
            throw new ErrorNegocio(409, 'ROL_DUPLICADO', `Ya existe un rol llamado ${nombre}`, { nombreRol: 'Ya existe' });
        }
    }
}

module.exports = new RolService();
module.exports.ROLES_BASE = ROLES_BASE;
