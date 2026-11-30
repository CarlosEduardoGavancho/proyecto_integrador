import { useState } from 'react';
import { Alert, Button, Checkbox, Input, Modal } from '../../components/ui/index.js';
import { useFormulario } from '../../hooks/useFormulario.js';
import { useMutacion } from '../../hooks/useMutacion.js';
import { actualizarPlan, crearPlan } from '../../services/planesService.js';
import { aCentimos } from '../../utils/dinero.js';
import { entero, largoMax, monto, requerido } from '../../utils/validacion.js';
import './plataforma.css';

const LIMITE_MAXIMO = 2147483647;
const CONFLICTOS = { PLAN_DUPLICADO: 'nombre' };
const ID_FORMULARIO = 'pla-form-plan';

const LIMITES = [
  { campo: 'maxUsuarios', etiqueta: 'Usuarios activos', ayuda: 'Entero de 1 o más' },
  { campo: 'maxReservasMes', etiqueta: 'Reservas por mes', ayuda: 'Entero de 1 o más' },
  { campo: 'maxPaquetes', etiqueta: 'Paquetes activos', ayuda: 'Entero de 1 o más' },
];

// Clave del casilla «Ilimitado» de cada límite. Vive en `valores` junto al campo.
const ilimitadoDe = (campo) => `ilimitado.${campo}`;

function valoresIniciales(plan) {
  const iniciales = {
    nombre: plan?.nombre ?? '',
    precioMensual: plan?.precioMensual ?? '',
    activo: plan ? plan.activo : true,
  };
  for (const { campo } of LIMITES) {
    const limite = plan ? plan[campo] : null;
    iniciales[campo] = limite === null || limite === undefined ? '' : String(limite);
    iniciales[ilimitadoDe(campo)] = plan ? plan[campo] === null : false;
  }
  return iniciales;
}

function validar(v) {
  const errores = {
    nombre: requerido(v.nombre, 'Escribe el nombre del plan') || largoMax(v.nombre, 50),
    precioMensual: monto(v.precioMensual),
  };
  for (const { campo } of LIMITES) {
    errores[campo] = v[ilimitadoDe(campo)] ? null : entero(v[campo], 1, LIMITE_MAXIMO);
  }
  return errores;
}

// number entero o null (ilimitado).
function valorLimite(v, campo) {
  return v[ilimitadoDe(campo)] ? null : Number(v[campo].trim());
}

// Crear: siempre los tres límites (number o null).
function datosDeAlta(v) {
  const datos = {
    nombre: v.nombre.trim(),
    precioMensual: v.precioMensual.trim(),
    activo: v.activo,
  };
  for (const { campo } of LIMITES) datos[campo] = valorLimite(v, campo);
  return datos;
}

// Editar: solo lo que cambió respecto al plan original.
function cambiosDe(plan, v) {
  const cambios = {};
  if (v.nombre.trim() !== plan.nombre) cambios.nombre = v.nombre.trim();
  if (aCentimos(v.precioMensual) !== aCentimos(plan.precioMensual)) cambios.precioMensual = v.precioMensual.trim();
  for (const { campo } of LIMITES) {
    const nuevo = valorLimite(v, campo);
    if (nuevo !== plan[campo]) cambios[campo] = nuevo;
  }
  if (v.activo !== plan.activo) cambios.activo = v.activo;
  return cambios;
}

// plan: null para crear. alGuardado recibe el plan que devuelve el backend.
export function PlanFormModal({ plan, alCerrar, alGuardado }) {
  const esEdicion = Boolean(plan);
  const { valores, errores, setValor, validarTodo, aplicarErrorApi } = useFormulario(valoresIniciales(plan), validar);
  const { ejecutar, enviando } = useMutacion((datos) => (esEdicion ? actualizarPlan(plan.id, datos) : crearPlan(datos)));
  const [mensajeGeneral, setMensajeGeneral] = useState(null);

  const enviar = async (e) => {
    e.preventDefault();
    setMensajeGeneral(null);
    if (!validarTodo()) return;
    const datos = esEdicion ? cambiosDe(plan, valores) : datosDeAlta(valores);
    if (esEdicion && Object.keys(datos).length === 0) {
      alCerrar();
      return;
    }
    try {
      const guardado = await ejecutar(datos);
      if (guardado) alGuardado(guardado);
    } catch (err) {
      setMensajeGeneral(aplicarErrorApi(err, CONFLICTOS));
    }
  };

  return (
    <Modal
      abierto
      titulo={esEdicion ? 'Editar plan' : 'Nuevo plan'}
      alCerrar={alCerrar}
      ancho="lg"
      bloquearCierre={enviando}
      pie={(
        <>
          <Button variante="secundario" onClick={alCerrar} disabled={enviando}>Cancelar</Button>
          <Button type="submit" form={ID_FORMULARIO} escritura cargando={enviando}>
            {esEdicion ? 'Guardar cambios' : 'Crear plan'}
          </Button>
        </>
      )}
    >
      <form id={ID_FORMULARIO} className="pla-formulario" onSubmit={enviar} noValidate>
        {mensajeGeneral && <Alert tono="peligro">{mensajeGeneral}</Alert>}

        <div className="pla-rejilla">
          <Input
            etiqueta="Nombre"
            nombre="nombre"
            valor={valores.nombre}
            alCambiar={setValor}
            error={errores.nombre}
            requerido
            maxLength={50}
            ayuda="Hasta 50 caracteres. No puede repetirse."
          />
          <Input
            etiqueta="Precio mensual (S/)"
            nombre="precioMensual"
            valor={valores.precioMensual}
            alCambiar={setValor}
            error={errores.precioMensual}
            requerido
            inputMode="decimal"
            placeholder="0.00"
            ayuda="Mayor que 0, con hasta 2 decimales."
          />
        </div>

        <fieldset className="pla-grupo">
          <legend className="pla-grupo__titulo">Límites del plan</legend>
          <p className="pla-grupo__ayuda">Marca «Ilimitado» para que la agencia no tenga tope en ese recurso.</p>
          <div className="pla-rejilla pla-rejilla--tres">
            {LIMITES.map(({ campo, etiqueta, ayuda }) => {
              const ilimitado = Boolean(valores[ilimitadoDe(campo)]);
              return (
                <div key={campo} className="pla-limite">
                  <Input
                    etiqueta={etiqueta}
                    nombre={campo}
                    valor={valores[campo]}
                    alCambiar={setValor}
                    error={errores[campo]}
                    requerido={!ilimitado}
                    disabled={ilimitado}
                    inputMode="numeric"
                    maxLength={10}
                    ayuda={ayuda}
                  />
                  <Checkbox
                    etiqueta="Ilimitado"
                    nombre={ilimitadoDe(campo)}
                    marcado={ilimitado}
                    alCambiar={setValor}
                  />
                </div>
              );
            })}
          </div>
        </fieldset>

        <Checkbox
          etiqueta="Plan activo"
          nombre="activo"
          marcado={valores.activo}
          alCambiar={setValor}
          ayuda="Un plan inactivo no se puede asignar a agencias."
        />
      </form>
    </Modal>
  );
}
