// Controladores HTTP de Auth: leen solo de req.valid y req.auth (aquí no hay req.context: no pasan por tenant),
// delegan en auth.service y responden con los helpers estándar. Endpoints de RF-02, RNF-02 y RN-02/RN-04.
const asyncHandler = require('../../utils/asyncHandler');
const { ok, created } = require('../../utils/respuesta');
const authService = require('./auth.service');

const login = asyncHandler(async (req, res) => {
  ok(res, await authService.login(req.valid.body));
});

const registrarAgencia = asyncHandler(async (req, res) => {
  created(res, await authService.registrarAgencia(req.valid.body));
});

const perfil = asyncHandler(async (req, res) => {
  ok(res, await authService.perfil(req.auth));
});

const cambiarPassword = asyncHandler(async (req, res) => {
  ok(res, await authService.cambiarPassword(req.auth, req.valid.body));
});

module.exports = { login, registrarAgencia, perfil, cambiarPassword };
