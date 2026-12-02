const analyses = [
  {
    "key": "button",
    "title": "Abrochar un botón",
    "first": "shirt-observe",
    "last": "shirt",
    "steps": [
      {
        "step": "Alcanzar el cierre",
        "id": "button-reach",
        "demand": "Control de tronco y cintura escapular, elevación del brazo y flexión del codo",
        "sign": "Llega en mesa pero pierde la posición a la altura del pecho.",
        "check": "Compara el mismo botón con la camisa puesta, primero con el codo apoyado y después con menos apoyo. Una mejoría orienta sobre la demanda proximal; por sí sola no identifica debilidad escapular."
      },
      {
        "step": "Localizar el borde y el ojal",
        "id": "button-touch",
        "demand": "Discriminación táctil con apoyo visual",
        "sign": "Busca el borde o pierde el ojal cuando queda oculto.",
        "check": "Con el antebrazo apoyado, comprueba si reconoce borde, tela y abertura al tacto y si mirar le ayuda."
      },
      {
        "step": "Coger y girar",
        "id": "button-pinch",
        "demand": "Oposición del pulgar y manipulación fina",
        "sign": "Puede retener el botón quieto pero se le escapa al girarlo.",
        "check": "Compara sostenerlo por el canto con orientarlo sin cambiar el tamaño del botón."
      },
      {
        "step": "Dirigir el canto al ojal",
        "id": "button-aim",
        "demand": "Precisión visuomotora y control de trayectoria",
        "sign": "Sujeta el botón pero sobrepasa la abertura.",
        "check": "Con el ojal estabilizado, observa si puede detener el borde delante de él antes de empujar."
      },
      {
        "step": "Tirar del borde",
        "id": "button-force",
        "demand": "Fuerza funcional de pinza y dosificación",
        "sign": "Lo orienta y agarra, pero pierde la presa al tirar.",
        "check": "Con el mismo botón, compara el agarre sin resistencia y la tracción con el botón medio pasado. Revisa rigidez del ojal, dolor, sensibilidad y orientación antes de atribuirlo a fuerza."
      },
      {
        "step": "Coordinar las dos manos",
        "id": "button-bimanual",
        "demand": "Estabilización de la tela y cambio de agarre",
        "sign": "El ojal se cierra al intentar pasar el botón.",
        "check": "Sostén tú la tela durante un intento. Observa qué cambia al devolver ese papel a la persona."
      },
      {
        "step": "Completar varios cierres",
        "id": "button-pace",
        "demand": "Fatigabilidad y mantenimiento de la postura",
        "sign": "Empieza con precisión y empeora durante el vestido.",
        "check": "Compara primer y último intento tolerado y pregunta por el esfuerzo percibido. Prueba una pausa antes de repetir."
      }
    ]
  },
  {
    "key": "face",
    "title": "Lavarse la cara",
    "first": "wash-observe",
    "last": "wash-full",
    "steps": [
      {
        "step": "Coger el paño",
        "id": "wash-grip",
        "demand": "Prensión y regulación del agarre",
        "sign": "El paño se desliza o se arruga bajo los dedos.",
        "check": "Mantén el brazo apoyado y compara tomar el paño extendido y doblado."
      },
      {
        "step": "Llevarlo a la mejilla",
        "id": "wash",
        "demand": "Alcance y control proximal",
        "sign": "Mantiene el paño en la mano pero no completa el recorrido.",
        "check": "Compara el mismo recorrido con y sin apoyo del codo dentro de su rango cómodo."
      },
      {
        "step": "Completar el aseo",
        "id": "wash-full",
        "demand": "Sostenimiento del brazo y fatigabilidad",
        "sign": "El primer pase es eficaz; luego pierde control.",
        "check": "Compara el primer pase con el siguiente tolerado y comprueba qué cambia después de apoyar el brazo."
      }
    ]
  }
];
export function analysisForGoal(text:string){
 if (/\b(abroch|desabroch|bot[oó]n)/i.test(text)) return analyses[0];
 if (/\b(cara|facial)/i.test(text)) return analyses[1];
 return undefined;
}
