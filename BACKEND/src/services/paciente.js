/**
 * Servicio de Pacientes (spec 006-pacientes · HU-42 a HU-49).
 *
 * Reglas:
 *  RN-10 Documento y correo del paciente son únicos; un paciente inactivo no recibe citas ni cobros.
 *  RN-11 Un paciente con citas, cobros o historia clínica no se elimina: solo se inactiva.
 *
 * OJO: la tabla PACIENTE no tiene columna "estado". El estado del paciente es el de su cuenta
 * (USUARIO); un paciente sin cuenta se considera ACTIVO y no se puede inactivar.
 * Tampoco hay columnas para acudiente, contacto de emergencia ni autorización de datos.
 */

const db = require('../config/database');
const Paciente = require('../models/Paciente');
const ErrorNegocio = require('../utils/ErrorNegocio');
const usuarioService = require('./usuario');
const { Validador, paginar, limpio } = require('../utils/validacion');

const TIPOS_DOCUMENTO = ['CC', 'TI', 'CE', 'PA'];
const GENEROS = ['MASCULINO', 'FEMENINO', 'OTRO'];

const SELECT_PACIENTE = `
    SELECT pa.*, COALESCE(u.estado, 'ACTIVO') AS estado
      FROM PACIENTE pa
      LEFT JOIN USUARIO u ON u.id_usuario = pa.id_usuario`;

class PacienteService {
    // ------------------------------------------------------------------ consultas

    /** Lista paginada; filtros: { q, estado, page, limit } (FR-004, FR-005). */
    async listar(filtros = {}) {
        const { page, limit, offset } = paginar(filtros);
        const condiciones = [];
        const parametros = [];

        if (filtros.q) {
            const texto = `%${filtros.q}%`;
            const digitos = String(filtros.q).replace(/\D/g, ''); // documento normalizado a dígitos
            condiciones.push(`(pa.nombres LIKE ? OR pa.apellidos LIKE ? OR CONCAT(pa.nombres, ' ', pa.apellidos) LIKE ?
                               OR pa.telefono LIKE ? ${digitos ? 'OR pa.numero_documento LIKE ?' : ''})`);
            parametros.push(texto, texto, texto, texto);
            if (digitos) parametros.push(`%${digitos}%`);
        }
        if (filtros.estado) {
            condiciones.push("COALESCE(u.estado, 'ACTIVO') = ?");
            parametros.push(String(filtros.estado).toUpperCase());
        }
        const where = condiciones.length ? `WHERE ${condiciones.join(' AND ')}` : '';

        const [{ total }] = await db.ejecutarConsulta(
            `SELECT COUNT(*) AS total FROM PACIENTE pa LEFT JOIN USUARIO u ON u.id_usuario = pa.id_usuario ${where}`, parametros);
        const filas = await db.ejecutarConsulta(
            `${SELECT_PACIENTE} ${where} ORDER BY pa.apellidos, pa.nombres LIMIT ? OFFSET ?`, [...parametros, limit, offset]);

        return { data: filas.map((f) => this.#aObjeto(f)), meta: { page, limit, total: Number(total) } };
    }

    async obtenerPorId(idPaciente) {
        const filas = await db.ejecutarConsulta(`${SELECT_PACIENTE} WHERE pa.id_paciente = ?`, [idPaciente]);
        if (filas.length === 0) {
            throw new ErrorNegocio(404, 'PACIENTE_NO_EXISTE', `No existe el paciente ${idPaciente}`);
        }
        return this.#aObjeto(filas[0]);
    }

    /** Para "mis datos" del paciente que inició sesión. */
    async obtenerPorUsuario(idUsuario) {
        const filas = await db.ejecutarConsulta(`${SELECT_PACIENTE} WHERE pa.id_usuario = ?`, [idUsuario]);
        if (filas.length === 0) {
            throw new ErrorNegocio(404, 'PACIENTE_NO_EXISTE', 'El usuario no tiene ficha de paciente');
        }
        return this.#aObjeto(filas[0]);
    }

    async buscarPorDocumento(numeroDocumento) {
        const filas = await db.ejecutarConsulta(`${SELECT_PACIENTE} WHERE pa.numero_documento = ?`,
            [String(numeroDocumento ?? '').trim()]);
        return filas.length ? this.#aObjeto(filas[0]) : null;
    }

    /**
     * Detalle con alertas médicas, próximas citas y saldo pendiente (FR-006).
     * incluirClinica = false oculta antecedentes y alergias (Recepcionista, FR-007).
     */
    async obtenerDetalle(idPaciente, { incluirClinica = true } = {}) {
        const paciente = await this.obtenerPorId(idPaciente);

        const citas = await db.ejecutarConsulta(
            `SELECT c.id_cita, c.fecha_hora, c.motivo, c.estado_cita, s.nombre_servicio,
                    CONCAT(pe.nombres, ' ', pe.apellidos) AS especialista
               FROM CITA c
               JOIN SERVICIO s     ON s.id_servicio = c.id_servicio
               JOIN ESPECIALISTA e ON e.id_especialista = c.id_especialista
               JOIN PERSONAL pe    ON pe.id_personal = e.id_personal
              WHERE c.id_paciente = ? AND c.fecha_hora >= NOW() AND c.estado_cita = 'PROGRAMADA'
              ORDER BY c.fecha_hora LIMIT 10`,
            [idPaciente]
        );
        const [{ saldo }] = await db.ejecutarConsulta(
            'SELECT COALESCE(SUM(saldo_pendiente), 0) AS saldo FROM VENTA WHERE id_paciente = ?', [idPaciente]);

        const detalle = {
            ...paciente,
            proximasCitas: citas.map((c) => ({
                idCita: c.id_cita, fechaHora: c.fecha_hora, motivo: c.motivo, estadoCita: c.estado_cita,
                servicio: c.nombre_servicio, especialista: c.especialista,
            })),
            saldoPendiente: Number(saldo),
        };

        if (incluirClinica) {
            const [historia] = await db.ejecutarConsulta(
                'SELECT antecedentes_medicos, alergias FROM HISTORIA_CLINICA WHERE id_paciente = ?', [idPaciente]);
            detalle.alertasMedicas = historia
                ? { alergias: historia.alergias, antecedentesMedicos: historia.antecedentes_medicos }
                : null;
        }
        return detalle;
    }

    // ------------------------------------------------------------------ escritura

    /**
     * Registra un paciente (HU-42).
     * datos: { tipoDocumento, numeroDocumento, nombres, apellidos, fechaNacimiento, genero, telefono,
     *          email, departamento, municipio, direccion, epsAseguradora }
     * Con "tx" se ejecuta dentro de otra transacción (registro en línea) y devuelve solo el id.
     */
    async crear(datos, tx = null, idUsuario = null) {
        this.#validar(datos);
        const conexion = tx || db;
        await this.#validarUnicos(datos, 0, conexion);

        const r = await conexion.ejecutarConsulta(
            `INSERT INTO PACIENTE (id_usuario, tipo_documento, numero_documento, nombres, apellidos, fecha_nacimiento, genero,
                                   telefono, email, departamento, municipio, direccion, eps_aseguradora)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [idUsuario, ...this.#valores(datos)]
        );
        return tx ? r.insertId : this.obtenerPorId(r.insertId);
    }

    /**
     * Edita los datos del paciente (HU-46).
     * soloContacto = true: el propio paciente solo cambia contacto, no su documento (FR-013).
     */
    async actualizar(idPaciente, datos, { soloContacto = false } = {}) {
        const actual = await this.obtenerPorId(idPaciente);
        if (actual.estado !== 'ACTIVO') {
            throw new ErrorNegocio(409, 'PACIENTE_INACTIVO', 'No se puede editar un paciente inactivo');
        }
        const camposContacto = ['telefono', 'email', 'departamento', 'municipio', 'direccion', 'epsAseguradora'];
        const nuevos = { ...actual };
        for (const [campo, valor] of Object.entries(datos)) {
            if (soloContacto && !camposContacto.includes(campo)) continue;
            if (campo in actual && valor !== undefined) nuevos[campo] = valor;
        }
        nuevos.fechaNacimiento = this.#fechaTexto(nuevos.fechaNacimiento);

        this.#validar(nuevos);
        await this.#validarUnicos(nuevos, idPaciente, db);

        await db.ejecutarConsulta(
            `UPDATE PACIENTE SET tipo_documento = ?, numero_documento = ?, nombres = ?, apellidos = ?, fecha_nacimiento = ?,
                    genero = ?, telefono = ?, email = ?, departamento = ?, municipio = ?, direccion = ?, eps_aseguradora = ?
              WHERE id_paciente = ?`,
            [...this.#valores(nuevos), idPaciente]
        );
        return this.obtenerPorId(idPaciente);
    }

    /** Activa o inactiva el paciente a través de su cuenta (HU-47). */
    async cambiarEstado(idPaciente, estado) {
        const actual = await this.obtenerPorId(idPaciente);
        if (!actual.idUsuario) {
            throw new ErrorNegocio(409, 'PACIENTE_SIN_CUENTA',
                'El paciente no tiene cuenta de usuario; la tabla PACIENTE no tiene columna de estado');
        }
        await usuarioService.cambiarEstado(actual.idUsuario, estado);
        return this.obtenerPorId(idPaciente);
    }

    /** Elimina solo pacientes sin citas, cobros ni historia clínica (HU-48, RN-11). */
    async eliminar(idPaciente) {
        const actual = await this.obtenerPorId(idPaciente);
        const [uso] = await db.ejecutarConsulta(
            `SELECT (SELECT COUNT(*) FROM CITA WHERE id_paciente = ?)             AS citas,
                    (SELECT COUNT(*) FROM VENTA WHERE id_paciente = ?)            AS cobros,
                    (SELECT COUNT(*) FROM HISTORIA_CLINICA WHERE id_paciente = ?) AS historias`,
            [idPaciente, idPaciente, idPaciente]
        );
        if (Number(uso.citas) + Number(uso.cobros) + Number(uso.historias) > 0) {
            throw new ErrorNegocio(409, 'PACIENTE_CON_HISTORIA',
                'El paciente tiene citas, cobros o historia clínica y no se puede eliminar; puede inactivarlo',
                { citas: Number(uso.citas), cobros: Number(uso.cobros), historiaClinica: Number(uso.historias) > 0 });
        }
        await db.transaccion(async (tx) => {
            await tx.ejecutarConsulta('DELETE FROM PACIENTE WHERE id_paciente = ?', [idPaciente]);
            if (actual.idUsuario) await tx.ejecutarConsulta('DELETE FROM USUARIO WHERE id_usuario = ?', [actual.idUsuario]);
        });
        return true;
    }

    /** Lo usan citas y cobros: lanza error si no existe o está inactivo (RN-10). */
    async validarActivo(idPaciente) {
        const paciente = await this.obtenerPorId(idPaciente);
        if (paciente.estado !== 'ACTIVO') {
            throw new ErrorNegocio(409, 'PACIENTE_INACTIVO', 'El paciente está inactivo');
        }
        return paciente;
    }

    // ------------------------------------------------------------------ privados

    #validar(datos) {
        const v = new Validador()
            .enLista('tipoDocumento', datos.tipoDocumento, TIPOS_DOCUMENTO)
            .texto('nombres', datos.nombres, { max: 30 })
            .texto('apellidos', datos.apellidos, { max: 30 })
            .fecha('fechaNacimiento', datos.fechaNacimiento, { pasada: true })
            .enLista('genero', datos.genero, GENEROS)
            .digitos('telefono', datos.telefono, { min: 10, max: 13 })
            .email('email', datos.email, { obligatorio: false, max: 40 })
            .texto('departamento', datos.departamento, { obligatorio: false, max: 60 })
            .texto('municipio', datos.municipio, { obligatorio: false, max: 30 })
            .texto('direccion', datos.direccion, { obligatorio: false, max: 50 })
            .texto('epsAseguradora', datos.epsAseguradora, { obligatorio: false, max: 60 });

        // El pasaporte puede tener letras; los demás documentos solo números
        if (String(datos.tipoDocumento).toUpperCase() === 'PA') v.texto('numeroDocumento', datos.numeroDocumento, { min: 5, max: 13 });
        else v.digitos('numeroDocumento', datos.numeroDocumento, { min: 5, max: 13 });
        v.validar();
    }

    async #validarUnicos(datos, idExcluir, conexion) {
        const doc = await conexion.ejecutarConsulta(
            'SELECT 1 FROM PACIENTE WHERE numero_documento = ? AND id_paciente <> ?', [String(datos.numeroDocumento).trim(), idExcluir]);
        if (doc.length) {
            throw new ErrorNegocio(409, 'DOCUMENTO_DUPLICADO', 'Ya existe un paciente con ese documento', { numeroDocumento: 'Ya registrado' });
        }
        if (limpio(datos.email)) {
            const correo = await conexion.ejecutarConsulta(
                'SELECT 1 FROM PACIENTE WHERE email = ? AND id_paciente <> ?', [String(datos.email).trim().toLowerCase(), idExcluir]);
            if (correo.length) {
                throw new ErrorNegocio(409, 'EMAIL_DUPLICADO', 'Ya existe un paciente con ese correo', { email: 'Ya registrado' });
            }
        }
    }

    #valores(d) {
        return [
            String(d.tipoDocumento).toUpperCase(), String(d.numeroDocumento).trim(), d.nombres.trim(), d.apellidos.trim(),
            d.fechaNacimiento, String(d.genero).toUpperCase(), String(d.telefono).trim(),
            limpio(d.email)?.toLowerCase() ?? null, limpio(d.departamento), limpio(d.municipio), limpio(d.direccion),
            limpio(d.epsAseguradora),
        ];
    }

    /** La BD devuelve fecha_nacimiento como Date; para validar y guardar la pasamos a 'YYYY-MM-DD'. */
    #fechaTexto(valor) {
        if (!(valor instanceof Date)) return valor;
        const dos = (n) => String(n).padStart(2, '0');
        return `${valor.getFullYear()}-${dos(valor.getMonth() + 1)}-${dos(valor.getDate())}`;
    }

    #aObjeto(fila) {
        return { ...Paciente.fromRow(fila).toJSON(), estado: fila.estado };
    }
}

module.exports = new PacienteService();
