/**
 * Servicio de Odontograma (spec 009-historia-clinica · HU-74).
 *
 * Reglas:
 *  RN-18 Los registros del odontograma NO se editan ni se eliminan: una corrección o un cambio
 *        es un registro nuevo que pasa a ser el vigente para esa pieza y superficie.
 *  FR-009 La pieza debe existir en el catálogo DIENTE (numeración FDI) y la superficie debe ser válida.
 */

const db = require('../config/database');
const Odontograma = require('../models/Odontograma');
const Diente = require('../models/Diente');
const ErrorNegocio = require('../utils/ErrorNegocio');
const logAuditoria = require('./logAuditoria');
const { Validador } = require('../utils/validacion');

const CARAS = ['OCLUSAL', 'INCISAL', 'VESTIBULAR', 'LINGUAL', 'PALATINA', 'MESIAL', 'DISTAL'];
const ESTADOS_TRATAMIENTO = ['PENDIENTE', 'EN_PROCESO', 'REALIZADO', 'EN_OBSERVACION', 'REEMPLAZO_REQUERIDO'];

const SELECT_REGISTRO = `
    SELECT o.*, d.numero_fdi, d.nombre_diente
      FROM ODONTOGRAMA o
      JOIN DIENTE d ON d.id_diente = o.id_diente`;

class OdontogramaService {
    /** Catálogo de dientes (numeración FDI). */
    async listarDientes() {
        const filas = await db.ejecutarConsulta('SELECT * FROM DIENTE ORDER BY numero_fdi');
        return filas.map((f) => Diente.fromRow(f));
    }

    /** Todos los registros de una historia, del más reciente al más antiguo (conserva el historial, FR-008). */
    async historial(idHistoria, { numeroFdi } = {}) {
        const parametros = [idHistoria];
        let filtro = '';
        if (numeroFdi) { filtro = 'AND d.numero_fdi = ?'; parametros.push(numeroFdi); }
        const filas = await db.ejecutarConsulta(
            `${SELECT_REGISTRO} WHERE o.id_historia = ? ${filtro} ORDER BY o.fecha_registro DESC, o.id_odontograma DESC`,
            parametros
        );
        return filas.map((f) => this.#aObjeto(f));
    }

    /** Estado vigente: el último registro de cada pieza y superficie (FR-007). */
    async estadoVigente(idHistoria) {
        const filas = await db.ejecutarConsulta(
            `${SELECT_REGISTRO}
              WHERE o.id_historia = ?
                AND o.id_odontograma = (SELECT MAX(o2.id_odontograma) FROM ODONTOGRAMA o2
                                         WHERE o2.id_historia = o.id_historia AND o2.id_diente = o.id_diente
                                           AND o2.cara_diente = o.cara_diente)
              ORDER BY d.numero_fdi, o.cara_diente`,
            [idHistoria]
        );
        return filas.map((f) => this.#aObjeto(f));
    }

    /**
     * Registra un hallazgo (HU-74). Nunca modifica registros anteriores.
     * datos: { idHistoria, numeroFdi, caraDiente, diagnostico, estadoTratamiento }
     */
    async registrar(datos, idUsuario) {
        new Validador()
            .entero('idHistoria', datos.idHistoria)
            .entero('numeroFdi', datos.numeroFdi, { min: 11, max: 85 })
            .enLista('caraDiente', datos.caraDiente, CARAS)
            .texto('diagnostico', datos.diagnostico, { max: 100 })
            .enLista('estadoTratamiento', datos.estadoTratamiento, ESTADOS_TRATAMIENTO, { obligatorio: false })
            .validar();

        const historia = await db.ejecutarConsulta('SELECT 1 FROM HISTORIA_CLINICA WHERE id_historia = ?', [datos.idHistoria]);
        if (historia.length === 0) {
            throw new ErrorNegocio(404, 'HISTORIA_NO_EXISTE', `No existe la historia ${datos.idHistoria}`);
        }
        const diente = await db.ejecutarConsulta('SELECT id_diente FROM DIENTE WHERE numero_fdi = ?', [datos.numeroFdi]);
        if (diente.length === 0) {
            throw new ErrorNegocio(422, 'DIENTE_NO_EXISTE', `La pieza ${datos.numeroFdi} no está en el catálogo de dientes`,
                { numeroFdi: 'Pieza no registrada en DIENTE' });
        }

        const r = await db.ejecutarConsulta(
            `INSERT INTO ODONTOGRAMA (id_historia, id_diente, cara_diente, diagnostico, estado_tratamiento)
             VALUES (?, ?, ?, ?, ?)`,
            [datos.idHistoria, diente[0].id_diente, String(datos.caraDiente).toUpperCase(), datos.diagnostico.trim(),
                datos.estadoTratamiento ? String(datos.estadoTratamiento).toUpperCase() : 'PENDIENTE']
        );
        await logAuditoria.registrar(idUsuario, 'INSERT', 'ODONTOGRAMA',
            `Hallazgo en pieza ${datos.numeroFdi} (${datos.caraDiente}) de la historia ${datos.idHistoria}`);

        const [fila] = await db.ejecutarConsulta(`${SELECT_REGISTRO} WHERE o.id_odontograma = ?`, [r.insertId]);
        return this.#aObjeto(fila);
    }

    #aObjeto(fila) {
        return { ...Odontograma.fromRow(fila).toJSON(), numeroFdi: fila.numero_fdi, nombreDiente: fila.nombre_diente };
    }
}

module.exports = new OdontogramaService();
module.exports.CARAS = CARAS;
module.exports.ESTADOS_TRATAMIENTO = ESTADOS_TRATAMIENTO;
