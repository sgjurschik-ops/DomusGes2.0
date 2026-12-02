import { notFound } from "next/navigation";
import { TherapyPlanner } from "@/features/patients/therapy-planner";

export default function PlannerPreview() {
  if (process.env.VERCEL_ENV !== "preview") notFound();
  return <main className="mx-auto max-w-5xl space-y-4 p-6">
    <header className="rounded-lg border p-4">
      <h1 className="text-xl font-semibold">Domus GES · Ficha de prueba</h1>
      <p>Caso ficticio. Los cambios se conservan hasta que cierres o recargues la página.</p>
    </header>
    <TherapyPlanner demo patientId="caso-ficticio" goals={[
      {id:"vestido",text:"Abrocharme la camisa para salir de casa",status:"En curso"},
      {id:"aseo",text:"Lavarme la cara con el paño",status:"En curso"}
    ]} visits={[{date:"02/12/2026",label:"Práctica del vestido en mesa",goalIds:["vestido"]}]} evaluations={[{date:"01/12/2026",label:"Valoración inicial ficticia"}]}/>
  </main>;
}
