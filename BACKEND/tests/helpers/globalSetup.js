/** globalSetup del proyecto `integration`: prepara dentalcare_test una vez antes de todas las pruebas. */
const { recrearBaseDePruebas } = require('./baseDatos');

module.exports = async () => {
    await recrearBaseDePruebas();
};
