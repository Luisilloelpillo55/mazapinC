const REPORT_PRIORITIES = new Set(['Baja', 'Media', 'Alta']);
const REPORT_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/;

function validateReportInput({ id, equipo, descripcion, prioridad }, { requireAll = true } = {}) {
  const errors = {};

  if (requireAll || id !== undefined) {
    if (typeof id !== 'string' || !REPORT_ID_PATTERN.test(id.trim())) {
      errors.id = 'El ID debe tener entre 1 y 64 caracteres alfanuméricos, guion o guion bajo.';
    }
  }

  if (requireAll || equipo !== undefined) {
    if (typeof equipo !== 'string' || !equipo.trim() || equipo.trim().length > 190) {
      errors.equipo = 'El equipo es obligatorio y no debe superar 190 caracteres.';
    }
  }

  if (requireAll || descripcion !== undefined) {
    if (typeof descripcion !== 'string' || !descripcion.trim() || descripcion.trim().length > 5000) {
      errors.descripcion = 'La descripción es obligatoria y no debe superar 5000 caracteres.';
    }
  }

  if (requireAll || prioridad !== undefined) {
    if (!REPORT_PRIORITIES.has(prioridad)) {
      errors.prioridad = 'La prioridad debe ser Baja, Media o Alta.';
    }
  }

  return Object.keys(errors).length ? errors : null;
}

module.exports = { validateReportInput };
