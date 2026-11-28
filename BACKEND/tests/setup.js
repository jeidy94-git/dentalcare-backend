/**
 * Variables de entorno de las pruebas. Se cargan antes de cada archivo de prueba y antes
 * que dotenv, que no sobrescribe variables ya definidas: así las pruebas NUNCA tocan la base
 * de desarrollo aunque BACKEND/.env apunte a ella.
 */
process.env.NODE_ENV = 'test';
process.env.DB_NAME = 'dentalcare_test';
process.env.JWT_SECRET = 'secreto_exclusivo_de_pruebas_dentalcare';
process.env.JWT_EXPIRES_IN = '1h';
// Spec 003: el correo nunca sale en pruebas; los mensajes quedan en la bandeja en memoria.
process.env.CORREO_MODO = 'consola';
process.env.FRONTEND_URL = 'http://localhost:5500';
