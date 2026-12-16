/* Plantillas de servicio, notas e ítems frecuentes de LEXSAN.
   Solo contiene redacción técnica: ningún cliente, precio ni cuenta bancaria. */
const LexQuoteTemplates = (() => {
  /* Servicios según la lista de la asesora (SERVICIOS LEXSAN, 30/11/2026), con la
     ortografía corregida. «match»: filas de la tabla que llaman al servicio; cada grupo
     es un componente y basta una de sus variantes. Gana el que cubre más componentes. */
  const variable = "Los costos calculados son variables y es de acuerdo a la evaluación de cada equipo.";
  const S = {
    desmontaje: "Desmontaje de accesorios ajenos al intercambiador de calor.",
    limpieza: "Limpieza interior y exterior del componente.",
    desincrustacion: "Desincrustación interior y exterior con aditivos químicos biodegradables.",
    neutralizacion: "Neutralización interior y exterior con aditivos químicos biodegradables.",
    tomas: "Rectificación de tomas del intercambiador de calor.",
    roscas: "Rectificación de roscas del intercambiador de calor.",
    aletas: "Alineamiento de aletas de transferencia térmica.",
    refrigerante: "Utilizar el refrigerante recomendable por el fabricante del motor.",
    soldeo: "Soldeo y/o reparación si es necesario.",
    soldaduraAl: "Aplicación de soldadura de Al. Norma ER 4047.",
    reforzamiento: "Reforzamiento de placa porta-tubo (ambos extremos).",
    sondeo: "Sondeo (limpieza tubo por tubo).",
    pruebaRad: "Prueba hidrostática de 0 a 15 psi durante 1 h. - Radiador de H2O.",
    pruebaIc: "Prueba hidrostática de 0 a 25 psi durante 1 h. - Intercooler.",
    desmontajeMontaje: "Desmontaje y montaje de radiador de H2O, intercooler, pandero, tanque de H2O.",
  };
  const base = [S.desmontaje, S.limpieza, S.desincrustacion, S.neutralizacion];
  // Filas de la tabla que identifican cada componente.
  const M = {
    radMant: ["Mantenimiento de radiador de H2O", "Evaluación, mantenimiento de radiador de H2O", "Mantenimiento, evaluación de radiador de H2O", "Mantenimiento, presurizado de radiador de H2O"],
    radRep: ["Mantenimiento, reparación de radiador de H2O", "Mantenimiento, sondeo, reparación de radiador de H2O", "Mantenimiento, sondeo de radiador de H2O", "Mantenimiento, sondeo de core (radiador)", "Evaluación, mantenimiento, reparación de radiador de H2O", "Evaluación, mantenimiento y reparación de radiador de H2O"],
    icMant: ["Mantenimiento de intercooler", "Evaluación, mantenimiento de intercooler", "Mantenimiento, evaluación de intercooler", "Mantenimiento, presurizado de intercooler"],
    icRep: ["Mantenimiento, reparación de intercooler", "Mantenimiento, sondeo, reparación de intercooler", "Evaluación, mantenimiento, reparación de intercooler"],
    desmontaje: ["Desmontaje y montaje de radiador completo"],
    descarte: ["Evaluación de radiador de H2O - DESCARTADO", "Evaluación de radiador - DESCARTADO"],
    colInf: ["Colector o tanque inferior de radiador de H2O", "Venta de colector o tanque inferior de radiador de H2O"],
    colSup: ["Colector o tanque superior de radiador de H2O", "Venta de colector o tanque superior de radiador de H2O"],
  };
  const service = (id, label, title, match, steps, findings) => ({ id: "lx-" + id, label, title, match, lines: match.map(g => g[0]), body: steps.join("\n"), notes: variable, findings });
  const templates = [
    service("rad-mant", "Radiador – mantenimiento", "MANTENIMIENTO, EVALUACIÓN DE RADIADOR DE H2O", [M.radMant],
      [...base, S.tomas, S.roscas, S.aletas, S.refrigerante, S.pruebaRad], []),
    service("rad-rep", "Radiador – reparación", "EVALUACIÓN, MANTENIMIENTO Y REPARACIÓN DE RADIADOR DE H2O", [M.radRep],
      [...base, "Sondeo (limpieza tubo por tubo). - Radiador de H2O.", S.soldeo, S.reforzamiento, S.tomas, S.roscas, S.aletas, S.pruebaRad],
      ["El radiador presenta polución en interior y exterior en panal y fugas en celdas."]),
    service("ic-mant", "Intercooler – mantenimiento", "MANTENIMIENTO, EVALUACIÓN DE INTERCOOLER", [M.icMant],
      [...base, S.tomas, S.roscas, S.aletas, S.pruebaIc], []),
    service("ic-rep", "Intercooler – reparación", "EVALUACIÓN, MANTENIMIENTO, REPARACIÓN DE INTERCOOLER", [M.icRep],
      [...base, S.soldeo, S.soldaduraAl, S.reforzamiento, "Reconstrucción de tanque superior.", S.tomas, S.roscas, S.pruebaIc],
      ["Intercooler presenta polución, fisura en celdas de panal y ruptura en tanque superior."]),
    service("rad-ic-mant", "Radiador e intercooler – mantenimiento", "EVALUACIÓN, MANTENIMIENTO DE RADIADOR DE H2O E INTERCOOLER", [M.radMant, M.icMant],
      [...base, S.soldeo, "Sondeo (limpieza tubo por tubo).", S.tomas, S.roscas, S.aletas, S.refrigerante, S.pruebaRad, S.pruebaIc],
      ["Radiador presenta contaminación en exterior del panal.", "Intercooler presenta aceite en interior y contaminación en exterior del panal."]),
    service("rad-ic-rep", "Radiador e intercooler – reparación", "EVALUACIÓN, MANTENIMIENTO, REPARACIÓN DE RADIADOR DE H2O E INTERCOOLER", [M.radRep, M.icRep],
      [...base, "Sondeo (limpieza tubo por tubo). - Radiador de H2O.", S.soldeo, S.soldaduraAl, "Reforzamiento de placa porta-tubo (ambos extremos). - Radiador de H2O.", "Rellenar con soldadura de aluminio en soportes. - Intercooler.", S.tomas, S.roscas, S.aletas, S.pruebaRad, S.pruebaIc],
      ["El radiador presenta fugas en las grapas de la tina superior y presencia de pegamento en la tina inferior.", "El intercooler presenta fugas en panal."]),
    service("rad-ic-rep-tanque", "Radiador e intercooler – reparación con destape de tanque", "EVALUACIÓN, MANTENIMIENTO, REPARACIÓN DE RADIADOR E INTERCOOLER", [M.radRep, M.icRep],
      [...base, "Reforzamiento de placa porta-tubo interior (ambos extremos).", "Destapar tanque superior y sellado del mismo.", S.soldaduraAl, S.soldeo, S.tomas, S.roscas, S.aletas, S.pruebaIc, S.pruebaRad],
      ["Intercooler presenta múltiples fugas de gran magnitud en diferentes puntos del panal.", "Radiador de H2O presenta polución en exterior de panal, fugas en ambos empaques de las tinas, obstrucción en los tubos y contaminación en interior del panal."]),
    service("ic-desmontaje", "Intercooler – reparación + desmontaje y montaje de radiador", "EVALUACIÓN, MANTENIMIENTO, REPARACIÓN DE INTERCOOLER Y DESMONTAJE MONTAJE DE RADIADOR COMPLETO", [M.desmontaje, [...M.icRep, ...M.icMant]],
      [S.desmontajeMontaje, S.desmontaje, S.limpieza, S.pruebaIc],
      ["Intercooler presenta fugas en panal.", "Radiador presenta fuga en tina superior."]),
    service("descarte", "Radiador para descartar + reparación de intercooler", "EVALUACIÓN DE RADIADOR DE H2O - DESCARTAR Y REPARACIÓN DE INTERCOOLER", [M.descarte, [...M.icRep, ...M.icMant]],
      ["Desmontaje de radiador de H2O, intercooler, tanque de H2O, pandero.", ...base, S.tomas, S.roscas, S.aletas, "Aplicación de soldadura de Al. Norma ER 4047. - Intercooler.", "Prueba hidrostática a 15 psi durante 4 h. - Radiador de H2O.", "Prueba hidrostática a 25 psi durante 4 h. - Intercooler."],
      ["El intercooler presenta fugas en diversos puntos del panal, así como en ambos extremos de los tanques superior e inferior.", "Radiador presenta fugas irreparables, no se puede reparar - DESCARTAR. Se recomienda cambiar por 1 nuevo."]),
    service("colector-inferior", "Venta de colector o tanque inferior + mantenimiento de intercooler", "VENTA DE COLECTOR O TANQUE INFERIOR DE RADIADOR DE H2O Y MANTENIMIENTO DE INTERCOOLER", [M.colInf, [...M.icMant, ...M.icRep]],
      [...base, S.tomas, S.roscas, "Destapar tanque superior y sellado del mismo. - Radiador de H2O.", S.sondeo, S.soldeo, "Aplicación de soldadura de Al. Norma ER 4047. - Intercooler.", S.aletas, "Cambio de colector o tanque inferior modelo original. Para intercambiadores de calor según muestra y modelo.", S.refrigerante, S.pruebaRad, S.pruebaIc],
      ["El intercooler no presenta fugas, pero presenta polución exterior en panal.", "El radiador presenta fugas en el panal y presenta fisura en tina inferior."]),
    service("colector-superior", "Venta de colector o tanque superior + reparación de intercooler", "VENTA DE COLECTOR O TANQUE SUPERIOR DE RADIADOR DE H2O Y REPARACIÓN DE INTERCOOLER", [M.colSup, [...M.icRep, ...M.icMant]],
      [...base, S.tomas, S.roscas, "Destapar tanque superior y sellado del mismo. - Radiador de H2O.", S.sondeo, S.soldeo, "Aplicación de soldadura de Al. Norma ER 4047. - Intercooler.", S.aletas, "Cambio de colector o tanque superior en material Al. (espesor 2 mm). Norma UNE-442-2. Para intercambiadores de calor según muestra y modelo.", S.refrigerante, S.pruebaRad, S.pruebaIc],
      ["Radiador presenta fugas en tanque superior.", "Intercooler presenta fugas en celdas del panal."]),
    service("tanque-combustible", "Tanque de combustible", "EVALUACIÓN, MANTENIMIENTO, REPARACIÓN DE TANQUE DE COMBUSTIBLE", [["Mantenimiento, reparación de tanque de combustible", "Evaluación, mantenimiento, reparación de tanque de combustible"]],
      ["Prueba hidrostática inicial de 0 a 20 psi.", S.desmontaje, "Limpieza exterior del componente.", "Desincrustación exterior con aditivos químicos biodegradables.", "Neutralización exterior con aditivos químicos biodegradables.", "Desgasificación interior del tanque de combustible.", "Aplicación de soldadura de Al. Norma ER 4047 (TIG).", "Colocación de niple.", "Prueba hidrostática de 0 a 25 psi durante 1 h. - Tanque de combustible."],
      ["El tanque de combustible presenta fugas y abolladuras."]),
    service("tanque-aire", "Tanque de aire", "EVALUACIÓN, MANTENIMIENTO, REPARACIÓN DE TANQUE DE AIRE", [["Mantenimiento, reparación de tanque de aire", "Evaluación, mantenimiento, reparación de tanque de aire"]],
      [...base, S.soldeo, "Aplicación de soldadura de Al para sellado de fisuras y puntos de fuga. Norma ER 4047 (TIG).", "Rectificación y recuperación de elementos roscados de las zonas de unión de las bridas de salida de aire.", "Acabado y limpieza de las zonas intervenidas.", "Prueba de hermeticidad para verificar la correcta eliminación de fugas de aire."],
      ["El tanque de aire presenta fugas."]),
    service("enfriador-caja", "Enfriador de caja", "EVALUACIÓN, MANTENIMIENTO, REPARACIÓN DE ENFRIADOR DE CAJA", [["Mantenimiento, reparación de enfriador de caja", "Evaluación, mantenimiento, reparación de enfriador de caja"]],
      [S.desmontaje, S.limpieza, "Desincrustación exterior con aditivos químicos biodegradables.", "Neutralización exterior con aditivos químicos biodegradables.", S.tomas, S.roscas, S.soldaduraAl, S.soldeo, S.aletas, "Prueba hidrostática de 0 a 25 psi durante 1 h. - Enfriador de caja."],
      ["Presenta fugas en el panal y en uno de los extremos de la tina superior del equipo."]),
    service("enfriador-rep", "Enfriador de aceite – reparación y sondeo", "EVALUACIÓN, MANTENIMIENTO, REPARACIÓN Y SONDEO DE ENFRIADOR DE ACEITE", [["Mantenimiento, reparación de enfriador de aceite", "Mantenimiento, reparación y sondeo de enfriador de aceite", "Evaluación, mantenimiento, reparación de enfriador de aceite"]],
      [...base, S.sondeo, "Aplicación de soldadura de Cu. Norma API.", S.tomas, S.roscas, S.refrigerante, "Prueba hidrostática de 0 a 120 psi durante 1 h. - Enfriador de aceite."],
      ["Enfriador de aceite presenta fugas en ambos tanques."]),
    service("enfriador-mant", "Enfriador de aceite – mantenimiento y sondeo", "EVALUACIÓN, MANTENIMIENTO Y SONDEO DE ENFRIADOR DE ACEITE", [["Mantenimiento de enfriador de aceite", "Mantenimiento y sondeo de enfriador de aceite", "Evaluación, mantenimiento de enfriador de aceite"]],
      [...base, S.sondeo, "Aplicación de soldadura de Cu. Norma API.", S.tomas, S.roscas, S.refrigerante, "Prueba hidrostática de 0 a 120 psi durante 1 h. - Enfriador de aceite."],
      ["Enfriador de aceite presenta fugas en ambos tanques."]),
    { id: "lx-supermix", label: "Mantenimiento y reparación (redacción Supermix)", title: "MANTENIMIENTO Y REPARACIÓN DE RADIADOR DE H2O", supermix: true, match: [], lines: ["Mantenimiento y reparación de radiador de H2O"], notes: variable, findings: [],
      body: ["Desmontaje de accesorios ajenos al intercambiador de calor.", "Limpieza interior y exterior del componente con agua presurizada.", "Limpieza exterior e interior del componente con aditivos químicos biodegradables.", "Neutralización exterior e interior con aditivos químicos.", "Aplicación de soldadura de Al. Norma ER 4047.", "Rectificación de tomas del intercambiador de calor.", "Rectificación de roscas del intercambiador de calor.", "Abrillantado y protección de las aletas de transferencia térmica y recuperación de las mismas.", "Pintado general de radiador y accesorios.", S.pruebaRad].join("\n") },
  ];
  // Venta: una sola hoja, sin descripción del servicio (como sus cotizaciones de venta).
  const sale = {
    note: "Usar refrigerante composición anticongelante Prestone, Zerex Valvoline, otros (NO VISTONY). Usar gomas de soportes y pernos de seguridad operativos.",
    warranty: "06 MESES POR DEFECTO DE FÁBRICA. (Si el radiador presenta oxidación en su interior, abolladura, fisura en colector no cubre garantía).",
    coolant: "NO",
    lines: ["Radiador de H2O importado", "Venta de radiador importado", "Colector o tanque superior de radiador de H2O", "Panal de intercooler importado", "Venta de enfriador de aceite", "Refrigerante Zerex extended life 1 gl", "Agua desmineralizada"],
  };
  const notes = [
    "Última reparación; si sigue presentando el mismo problema se recomienda cambio por uno nuevo.",
    "Reparación sin garantía.",
    "Estos costos no incluyen reparación.",
    "No se realiza instalación de mangueras a motor.",
    "Usar sellador líquido Abro.",
  ];
  const items = [
    "Desmontaje y montaje de radiador completo",
    "Agua desmineralizada",
    "Sellador líquido Abro",
    "Refrigerante Zerex Extended Life 1 gl",
  ];
  const costs = [
    ["Materiales", "Aditivo desengrasante", "gl"], ["Materiales", "Aditivo desincrustante", "gl"],
    ["Materiales", "Soldadura de Al.", "varilla"], ["Materiales", "Soldadura de Sn.", "varilla"],
    ["Materiales", "Escobilla de acero", "und"], ["Materiales", "Pintura gloss automotriz 1/8 gl", "und"],
    ["Materiales", "Thinner", "gl"], ["Materiales", "Lija", "und"], ["Materiales", "Huaype", "kg"],
    ["Materiales", "Detergente", "kg"], ["Materiales", "Disco de corte", "und"],
    ["Materiales", "Plancha de aluminio", "m2"], ["Materiales", "Tubo de aluminio", "m"],
    ["Equipos utilizados", "Equipo de oxicorte", "hora"], ["Equipos utilizados", "Compresora", "hora"],
    ["Equipos utilizados", "Hidrolavadora", "hora"], ["Equipos utilizados", "Taladro de banco", "hora"],
    ["Mano de obra", "Técnico especializado primero", "hora"], ["Mano de obra", "Técnico especializado segundo", "hora"],
  ].map(([group, desc, unit]) => ({ group, desc, unit }));
  return { templates, notes, items, costs, sale, variable, rows: M };
})();
if (typeof module !== "undefined") module.exports = LexQuoteTemplates;
