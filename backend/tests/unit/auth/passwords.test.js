// Pruebas unitarias de contraseñas (D5, D6; RNF-02): política de passwordSchema, hash y comparación.
jest.mock('@prisma/client', () => require('../mocks/prismaClient'));
const bcrypt = require('bcryptjs');
const {
  passwordSchema, hashPassword, compararPassword, HASH_FICTICIO,
} = require('../../../src/modules/auth/passwords');

const mensajes = (valor) => {
  const r = passwordSchema.safeParse(valor);
  return r.success ? null : r.error.issues.map((i) => i.message);
};

describe('passwordSchema (política de contraseñas nuevas)', () => {
  it("'Prueba1234!' es válida", () => {
    expect(passwordSchema.safeParse('Prueba1234!').success).toBe(true);
  });

  it('7 caracteres -> inválida; 8 caracteres -> válida', () => {
    expect(mensajes('Abcde12')).toEqual(expect.arrayContaining([expect.stringMatching(/al menos 8/)]));
    expect(passwordSchema.safeParse('Abcdef12').success).toBe(true);
  });

  it('sin dígito -> inválida', () => {
    expect(mensajes('SoloLetrasAqui')).toEqual(expect.arrayContaining([expect.stringMatching(/dígito/)]));
  });

  it('sin letra -> inválida', () => {
    expect(mensajes('1234567890')).toEqual(expect.arrayContaining([expect.stringMatching(/letra/)]));
  });

  it('73 caracteres ASCII -> inválida; 72 -> válida', () => {
    expect(mensajes(`A1${'a'.repeat(71)}`)).toEqual(expect.arrayContaining([expect.stringMatching(/72/)]));
    expect(passwordSchema.safeParse(`A1${'a'.repeat(70)}`).success).toBe(true);
  });

  it('73 bytes UTF-8 con caracteres multibyte (menos de 72 caracteres) -> inválida', () => {
    const multibyte = `A1${'ñ'.repeat(36)}x`; // 39 caracteres, 2 + 72 + 1 = 75 bytes
    expect(multibyte.length).toBeLessThanOrEqual(72);
    expect(Buffer.byteLength(multibyte, 'utf8')).toBeGreaterThan(72);
    expect(mensajes(multibyte)).toEqual(expect.arrayContaining([expect.stringMatching(/72 bytes/)]));
  });

  it('exactamente 72 bytes con multibyte -> válida', () => {
    const exacto = `A1${'ñ'.repeat(35)}`; // 37 caracteres, 2 + 70 = 72 bytes
    expect(Buffer.byteLength(exacto, 'utf8')).toBe(72);
    expect(passwordSchema.safeParse(exacto).success).toBe(true);
  });

  it('no es texto -> inválida', () => {
    expect(passwordSchema.safeParse(12345678).success).toBe(false);
    expect(passwordSchema.safeParse(undefined).success).toBe(false);
    expect(passwordSchema.safeParse(null).success).toBe(false);
  });
});

describe('hashPassword / compararPassword', () => {
  it('el hash no es la contraseña en claro y se verifica con bcrypt', async () => {
    const hash = await hashPassword('Prueba1234!');
    expect(hash).not.toContain('Prueba1234!');
    expect(hash).toMatch(/^\$2[aby]\$04\$/); // BCRYPT_ROUNDS = 4 en pruebas
    expect(await compararPassword('Prueba1234!', hash)).toBe(true);
    expect(await compararPassword('Otra12345', hash)).toBe(false);
  });

  it('dos hashes de la misma contraseña difieren (sal)', async () => {
    expect(await hashPassword('Prueba1234!')).not.toBe(await hashPassword('Prueba1234!'));
  });

  describe('con espía de bcrypt.compare', () => {
    let espia;
    beforeEach(() => {
      espia = jest.spyOn(bcrypt, 'compare');
    });
    afterEach(() => espia.mockRestore());

    it.each([null, undefined, '', 5])('hash %p -> false y compara contra HASH_FICTICIO', async (hash) => {
      expect(await compararPassword('Prueba1234!', hash)).toBe(false);
      expect(espia).toHaveBeenCalledTimes(1);
      expect(espia).toHaveBeenCalledWith('Prueba1234!', HASH_FICTICIO);
    });

    it('con un hash real llama a bcrypt.compare una vez', async () => {
      const hash = bcrypt.hashSync('Prueba1234!', 4);
      expect(await compararPassword('Prueba1234!', hash)).toBe(true);
      expect(espia).toHaveBeenCalledTimes(1);
      expect(espia).toHaveBeenCalledWith('Prueba1234!', hash);
    });

    it('una contraseña que no es texto se trata como cadena vacía y no lanza', async () => {
      const hash = bcrypt.hashSync('Prueba1234!', 4);
      expect(await compararPassword(undefined, hash)).toBe(false);
      expect(await compararPassword({ $ne: '' }, hash)).toBe(false);
    });
  });

  it('HASH_FICTICIO es un hash bcrypt válido que no coincide con nada razonable', async () => {
    expect(HASH_FICTICIO).toMatch(/^\$2[aby]\$04\$/);
    expect(await bcrypt.compare('Prueba1234!', HASH_FICTICIO)).toBe(false);
  });
});
