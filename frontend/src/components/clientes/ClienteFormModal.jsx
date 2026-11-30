import { useEffect, useState } from 'react';
import { Alert, Button, Input, Modal, Select } from '../ui/index.js';
import { crearCliente, actualizarCliente } from '../../services/clientesService.js';
import { useFormulario } from '../../hooks/useFormulario.js';
import { useMutacion } from '../../hooks/useMutacion.js';
import { useToast } from '../../context/ToastContext.jsx';
import { TIPOS_DOCUMENTO } from '../../utils/estados.js';
import { dni, email, largoMax, requerido } from '../../utils/validacion.js';
import '../../pages/clientes/clientes.css';

// Contrato fijo (plan 5.4):
//   <ClienteFormModal abierto cliente={Cliente|null} alCerrar={fn} alGuardar={(clienteGuardado) => {}} />
// `cliente` null = crear; con un Cliente = editar. `alGuardar` recibe el cliente que devuelve el backend.

const ID_FORM = 'cli-form-cliente';
const VACIO = { tipoDocumento: 'DNI', documento: '', nombres: '', apellidos: '', email: '', telefono: '' };
const CAMPOS_TEXTO = ['documento', 'nombres', 'apellidos'];
const CAMPOS_OPCIONALES = ['email', 'telefono'];

// En un conflicto de documento se pinta el campo (y el Alert conserva el aviso general).
const CONFLICTOS = { DUPLICADO: { campo: 'documento', mensaje: 'Ya existe un cliente con ese documento' } };

function inicialDe(cliente) {
  if (!cliente) return VACIO;
  return {
    tipoDocumento: cliente.tipoDocumento,
    documento: cliente.documento ?? '',
    nombres: cliente.nombres ?? '',
    apellidos: cliente.apellidos ?? '',
    email: cliente.email ?? '',
    telefono: cliente.telefono ?? '',
  };
}

function validar(v) {
  return {
    documento: requerido(v.documento) || largoMax(v.documento, 20) || dni(v.tipoDocumento, v.documento),
    nombres: requerido(v.nombres) || largoMax(v.nombres, 80),
    apellidos: requerido(v.apellidos) || largoMax(v.apellidos, 80),
    email: email(v.email),
    telefono: largoMax(v.telefono, 20),
  };
}

// Crear: sin campos vacíos. Editar: solo lo que cambió respecto del cliente; email/teléfono vaciados van como null.
function construirCuerpo(valores, cliente) {
  const base = inicialDe(cliente);
  const cuerpo = {};
  if (!cliente) {
    cuerpo.tipoDocumento = valores.tipoDocumento;
    for (const c of CAMPOS_TEXTO) cuerpo[c] = valores[c].trim();
    for (const c of CAMPOS_OPCIONALES) {
      const t = valores[c].trim();
      if (t !== '') cuerpo[c] = t;
    }
    return cuerpo;
  }
  if (valores.tipoDocumento !== base.tipoDocumento) cuerpo.tipoDocumento = valores.tipoDocumento;
  for (const c of CAMPOS_TEXTO) {
    const t = valores[c].trim();
    if (t !== base[c]) cuerpo[c] = t;
  }
  for (const c of CAMPOS_OPCIONALES) {
    const t = valores[c].trim();
    if (t !== base[c]) cuerpo[c] = t === '' ? null : t;
  }
  return cuerpo;
}

export function ClienteFormModal({ abierto, cliente = null, alCerrar, alGuardar }) {
  const esEdicion = Boolean(cliente);
  const { valores, errores, setValor, validarTodo, aplicarErrorApi, reset } = useFormulario(inicialDe(cliente), validar);
  const [errorGeneral, setErrorGeneral] = useState(null);
  const toast = useToast();
  const { ejecutar, enviando } = useMutacion((cuerpo) => (
    esEdicion ? actualizarCliente(cliente.id, cuerpo) : crearCliente(cuerpo)
  ));

  useEffect(() => {
    if (!abierto) return;
    reset(inicialDe(cliente));
    setErrorGeneral(null);
  }, [abierto, cliente, reset]);

  async function enviar(e) {
    e.preventDefault();
    setErrorGeneral(null);
    if (!validarTodo()) return;
    const cuerpo = construirCuerpo(valores, cliente);
    if (esEdicion && Object.keys(cuerpo).length === 0) {
      alCerrar();
      return;
    }
    try {
      const guardado = await ejecutar(cuerpo);
      toast.exito(esEdicion ? 'Cambios guardados' : 'Cliente registrado');
      alGuardar(guardado);
    } catch (err) {
      setErrorGeneral(aplicarErrorApi(err, CONFLICTOS));
    }
  }

  return (
    <Modal
      abierto={abierto}
      titulo={esEdicion ? 'Editar cliente' : 'Nuevo cliente'}
      alCerrar={alCerrar}
      bloquearCierre={enviando}
      pie={(
        <>
          <Button variante="secundario" onClick={alCerrar} disabled={enviando}>Cancelar</Button>
          <Button type="submit" form={ID_FORM} cargando={enviando} escritura>
            {esEdicion ? 'Guardar cambios' : 'Registrar cliente'}
          </Button>
        </>
      )}
    >
      <form id={ID_FORM} className="cli-form" noValidate onSubmit={enviar}>
        {errorGeneral && <Alert tono="peligro">{errorGeneral}</Alert>}
        <div className="cli-form__grid cli-form__grid--documento">
          <Select
            etiqueta="Tipo de documento"
            nombre="tipoDocumento"
            valor={valores.tipoDocumento}
            alCambiar={setValor}
            opciones={TIPOS_DOCUMENTO}
            vacio={null}
            requerido
          />
          <Input
            etiqueta="Número de documento"
            nombre="documento"
            valor={valores.documento}
            alCambiar={setValor}
            error={errores.documento}
            ayuda={valores.tipoDocumento === 'DNI' ? '8 dígitos' : undefined}
            inputMode={valores.tipoDocumento === 'DNI' ? 'numeric' : undefined}
            maxLength={20}
            autoComplete="off"
            requerido
          />
        </div>
        <div className="cli-form__grid">
          <Input
            etiqueta="Nombres"
            nombre="nombres"
            valor={valores.nombres}
            alCambiar={setValor}
            error={errores.nombres}
            maxLength={80}
            autoComplete="off"
            requerido
          />
          <Input
            etiqueta="Apellidos"
            nombre="apellidos"
            valor={valores.apellidos}
            alCambiar={setValor}
            error={errores.apellidos}
            maxLength={80}
            autoComplete="off"
            requerido
          />
        </div>
        <div className="cli-form__grid">
          <Input
            etiqueta="Correo electrónico"
            nombre="email"
            type="email"
            valor={valores.email}
            alCambiar={setValor}
            error={errores.email}
            maxLength={120}
            autoComplete="off"
          />
          <Input
            etiqueta="Teléfono"
            nombre="telefono"
            type="tel"
            valor={valores.telefono}
            alCambiar={setValor}
            error={errores.telefono}
            maxLength={20}
            autoComplete="off"
          />
        </div>
      </form>
    </Modal>
  );
}
