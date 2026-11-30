import { useState } from 'react';
import { Alert } from '../../components/ui/Alert.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Input } from '../../components/ui/Input.jsx';
import { Modal } from '../../components/ui/Modal.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { useFormulario } from '../../hooks/useFormulario.js';
import { useMutacion } from '../../hooks/useMutacion.js';
import { actualizarAgencia } from '../../services/agenciasService.js';
import { email as validarEmail, largoMax, requerido } from '../../utils/validacion.js';
import './agencias.css';

const ID_FORMULARIO = 'age-formulario-datos';

const validar = (v) => ({
  nombre: requerido(v.nombre, 'Escribe el nombre de la agencia') || largoMax(v.nombre, 120),
  email: requerido(v.email, 'Escribe el correo de la agencia') || validarEmail(v.email),
  telefono: largoMax(v.telefono, 20),
});

function Formulario({ agencia, alCerrar, alGuardar }) {
  const { notificar } = useToast();
  const inicial = { nombre: agencia.nombre, email: agencia.email, telefono: agencia.telefono ?? '' };
  const { valores, errores, setValor, validarTodo, aplicarErrorApi } = useFormulario(inicial, validar);
  const { ejecutar, enviando } = useMutacion((cuerpo) => actualizarAgencia(agencia.id, cuerpo));
  const [mensajeGeneral, setMensajeGeneral] = useState(null);

  const enviar = async (e) => {
    e.preventDefault();
    setMensajeGeneral(null);
    if (!validarTodo()) return;
    // Solo cambios. El teléfono vaciado se envía como null (el backend lo admite); el RUC no se edita.
    const cuerpo = {};
    if (valores.nombre.trim() !== agencia.nombre) cuerpo.nombre = valores.nombre.trim();
    if (valores.email.trim() !== agencia.email) cuerpo.email = valores.email.trim();
    const telefono = valores.telefono.trim();
    if (telefono !== (agencia.telefono ?? '')) cuerpo.telefono = telefono === '' ? null : telefono;
    if (Object.keys(cuerpo).length === 0) {
      notificar({ tipo: 'info', mensaje: 'No hay cambios que guardar.' });
      alCerrar();
      return;
    }
    try {
      await ejecutar(cuerpo);
      notificar({ tipo: 'exito', mensaje: 'Cambios guardados' });
      alGuardar();
    } catch (err) {
      setMensajeGeneral(aplicarErrorApi(err));
    }
  };

  return (
    <Modal
      abierto
      titulo="Editar datos de la agencia"
      alCerrar={alCerrar}
      bloquearCierre={enviando}
      pie={(
        <>
          <Button variante="secundario" onClick={alCerrar} disabled={enviando}>Cancelar</Button>
          <Button type="submit" form={ID_FORMULARIO} cargando={enviando}>Guardar cambios</Button>
        </>
      )}
    >
      <form id={ID_FORMULARIO} className="age-formulario" onSubmit={enviar} noValidate>
        {mensajeGeneral && <Alert tono="peligro">{mensajeGeneral}</Alert>}
        <Input etiqueta="Nombre" nombre="nombre" valor={valores.nombre} alCambiar={setValor} error={errores.nombre} maxLength={120} requerido />
        <Input etiqueta="RUC" nombre="ruc" valor={agencia.ruc} disabled readOnly ayuda="El RUC no se puede cambiar." />
        <Input etiqueta="Correo" nombre="email" type="email" valor={valores.email} alCambiar={setValor} error={errores.email} maxLength={120} requerido />
        <Input etiqueta="Teléfono" nombre="telefono" type="tel" valor={valores.telefono} alCambiar={setValor} error={errores.telefono} maxLength={20} />
      </form>
    </Modal>
  );
}

export function AgenciaFormModal({ abierto, agencia, alCerrar, alGuardar }) {
  if (!abierto || !agencia) return null;
  return <Formulario agencia={agencia} alCerrar={alCerrar} alGuardar={alGuardar} />;
}
