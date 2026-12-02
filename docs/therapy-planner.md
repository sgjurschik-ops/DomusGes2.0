# Planificador TO · EM

En la ficha del paciente, la pestaña **Planificador TO** está disponible para su terapeuta ocupacional asignado. Permite recuperar la última valoración, el seguimiento asociado al objetivo elegido y los borradores propios. Los planes se guardan por profesional y paciente. Una ausencia se puede duplicar y reprogramar conservando la sesión original.

La biblioteca contiene 18 actividades y nueve imágenes de referencia generadas de los materiales. La propuesta domiciliaria editable prioriza coincidencias entre la ocupación descrita en el objetivo y las actividades del área seleccionada. La fatiga percibida y la pérdida de rendimiento observada condicionan el reparto orientativo de práctica y pausas. El profesional revisa la propuesta antes de descargar el PDF. La exportación incluye objetivo, materiales, instrucciones y adaptaciones. Las notas privadas y la historia clínica quedan fuera del documento.

## Verificación y despliegue

La migración aditiva está en `supabase/2026-12-02-therapy-plan.sql`. Se comprobó sobre una base PostgreSQL local creada a partir del esquema anterior, con identidades ficticias y roles anon y authenticated. La aplicación accede a través de Prisma. La tabla activa RLS y revoca el acceso directo a ambos roles. La API exige sesión de terapeuta ocupacional asignado y filtra por profesional. Se probaron guardado, recuperación, ausencia, copia, objetivo ajeno y accesos denegados.

Se verificaron la compilación de Next con webpack, TypeScript y la exportación en Chromium. Antes de incorporar pacientes reales queda pendiente validar la configuración de los roles del entorno de destino y la adecuación clínica de fichas, tiempos y adaptaciones con el equipo. Las referencias concretas están disponibles en el panel de razonamiento. Las ilustraciones y fichas son de elaboración propia.
