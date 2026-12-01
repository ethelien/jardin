/* Catálogo de especies (valores orientativos para Valencia).
 w = días entre riegos [invierno, primavera, verano, otoño] en maceta de plástico
 fd = días entre abonados; fm = [mes desde, mes hasta]; fr = mínima (°C) bajo la que protegerla */
const T=(m,t)=>({m:m,t:t});
const P=(id,n,s,pl,sun,w,fd,fm,fr,nt,tk,st)=>({id:id,n:n,s:s,pl:pl,sun:sun,w:w,fd:fd,fm:fm,fr:fr,nt:nt||"",tk:tk||[],st:st||""});
export const CAT=[
P("jazmin-chino","Jazmín chino","Jasminum polyanthum","exterior","Sol directo o luz muy brillante",[6,4,3,4],15,[3,9],0,"Florece sobre madera del año anterior (feb-abr) y necesita un invierno fresco. Con el agua dura de Valencia, mejor agua de lluvia.",[T([3],"Empezar a abonar con abono para plantas con flor"),T([4,5],"Podar justo tras la floración: quitar tallos secos y aclarar"),T([6,7,8],"Mirar el envés de las hojas por si hay ácaros o cochinilla"),T([11,12],"Sin abonar: solo limpiar hojas secas")],"Invierno: todo el sol posible. Verano: sol de mañana y sombra en las horas centrales."),
P("jazmin-comun","Jazmín común","Jasminum officinale","exterior","Sol directo o semisombra luminosa",[6,4,3,4],15,[3,9],-4,"Florece en verano sobre brotes del año: poda a finales de invierno.",[T([2,3],"Poda de formación y aclarado"),T([6,7,8],"Revisar plagas en el envés")]),
P("jazmin-estrellado","Jazmín estrellado","Trachelospermum jasminoides","exterior","Sol o semisombra",[7,5,3,5],15,[3,9],-8,"Muy típico en Valencia. Florece mayo-julio: poda tras la floración.",[T([7,8],"Poda tras la floración")]),
P("geranio","Geranio","Pelargonium","exterior","Sol directo",[8,5,3,5],14,[3,10],2,"No encharcar. Quitar flores y hojas marchitas.",[T([2,3],"Poda ligera de formación"),T([5,6,7,8,9],"Quitar flores marchitas cada semana")]),
P("lavanda","Lavanda","Lavandula","exterior","Sol directo",[16,10,7,10],0,[0,0],-8,"Odia el exceso de agua. Sustrato muy drenante.",[T([8,9],"Podar tras la floración sin llegar a la madera vieja")]),
P("romero","Romero","Salvia rosmarinus","exterior","Sol directo",[16,10,7,10],0,[0,0],-8,"Muy resistente. Riego escaso.",[T([4,5],"Podar tras la floración")]),
P("tomillo","Tomillo","Thymus","exterior","Sol directo",[16,10,6,10],0,[0,0],-10,"Riego escaso y sustrato muy drenante.",[]),
P("buganvilla","Buganvilla","Bougainvillea","exterior","Sol directo",[12,6,3,6],14,[3,9],3,"Florece mejor con el sustrato casi seco entre riegos.",[T([2,3],"Poda de formación"),T([10,11],"Proteger si bajan de 5 °C")]),
P("hibisco","Hibisco","Hibiscus rosa-sinensis","exterior","Sol, mejor sin viento",[6,3,2,4],10,[3,10],6,"Sensible al frío. Pide riego frecuente en verano.",[T([3],"Poda ligera"),T([11,12,1,2],"Protegerlo del frío y del viento")]),
P("rosal","Rosal","Rosa","exterior","Sol directo",[8,4,2,4],21,[3,9],-10,"Riega al pie, sin mojar las hojas.",[T([1,2],"Poda de invierno"),T([5,6,7,8,9],"Quitar flores marchitas")]),
P("limonero","Limonero en maceta","Citrus limon","exterior","Sol directo",[8,5,3,5],21,[3,10],0,"Abono para cítricos con hierro si amarillean las hojas.",[T([3],"Abonar con abono para cítricos"),T([11,12],"Vigilar las heladas")]),
P("citrico","Naranjo o mandarino en maceta","Citrus","exterior","Sol directo",[8,5,3,5],21,[3,10],0,"Cuidados como el limonero.",[T([3],"Abonar con abono para cítricos")]),
P("olivo","Olivo en maceta","Olea europaea","exterior","Sol directo",[16,10,6,10],30,[3,8],-8,"Aguanta bien la sequía.",[T([2,3],"Poda de aclarado")]),
P("higuera","Higuera","Ficus carica","exterior","Sol directo",[14,8,4,8],30,[3,8],-10,"Pierde la hoja en invierno: es normal.",[T([1,2],"Poda de invierno")]),
P("adelfa","Adelfa","Nerium oleander","exterior","Sol directo",[10,6,3,6],30,[3,8],-5,"Muy resistente. Tóxica: usa guantes al podar.",[T([9,10],"Poda tras la floración")]),
P("hiedra","Hiedra","Hedera helix","exterior","Semisombra",[6,4,3,4],30,[3,9],-15,"Muy resistente.",[]),
P("pasiflora","Pasiflora","Passiflora caerulea","exterior","Sol o semisombra",[7,4,3,4],15,[3,9],-3,"Trepadora vigorosa: necesita guía.",[T([2,3],"Poda de aclarado")]),
P("plumbago","Plumbago","Plumbago auriculata","exterior","Sol directo",[8,5,3,5],21,[3,9],-3,"Florece todo el verano.",[T([2,3],"Poda de formación")]),
P("hortensia","Hortensia","Hydrangea macrophylla","exterior","Semisombra",[5,3,2,3],14,[3,8],-15,"Agua sin cal. Necesita sombra en las horas centrales.",[T([2,3],"Retirar flores secas y podar ligeramente")]),
P("camelia","Camelia","Camellia japonica","exterior","Semisombra",[6,4,3,4],21,[3,6],-8,"Sustrato ácido y agua sin cal. Florece en invierno.",[]),
P("gardenia","Gardenia","Gardenia jasminoides","exterior","Luz brillante sin sol fuerte",[6,4,3,4],14,[3,9],5,"Sustrato ácido, agua sin cal. No mover cuando tiene botones.",[]),
P("albahaca","Albahaca","Ocimum basilicum","exterior","Sol de mañana",[4,3,2,3],14,[4,9],10,"No tolera el frío: entrar en casa por debajo de 10 °C.",[T([6,7,8],"Pinzar las flores para que siga brotando")]),
P("menta","Menta","Mentha","exterior","Semisombra",[5,3,2,3],30,[3,9],-5,"Mantener húmeda. Se extiende: mejor en maceta propia."),
P("perejil","Perejil","Petroselinum crispum","exterior","Semisombra",[5,3,2,3],21,[3,9],-8,"Cosechar las hojas externas."),
P("tomate","Tomate","Solanum lycopersicum","exterior","Sol directo",[4,3,2,3],14,[4,9],5,"Riega al pie, regular. Necesita tutor.",[T([5,6,7,8],"Quitar chupones y atar al tutor")]),
P("fresa","Fresa","Fragaria","exterior","Sol o semisombra",[5,3,2,3],14,[3,8],-10,"Mantener húmeda sin encharcar."),
P("yuca","Yuca","Yucca","exterior","Sol directo",[16,10,6,10],0,[0,0],-10,"Aguanta la sequía."),
P("aloe","Aloe vera","Aloe vera","interior","Luz brillante o sol suave",[24,14,10,14],0,[0,0],5,"Riega solo con el sustrato completamente seco."),
P("suculentas","Suculentas","Crassulaceae","interior","Luz brillante",[24,14,10,14],0,[0,0],5,"Mejor poco y espaciado que mucho."),
P("jade","Árbol de jade","Crassula ovata","interior","Luz brillante",[24,14,10,14],0,[0,0],5,"No encharcar. Arrugas en las hojas = sed."),
P("kalanchoe","Kalanchoe","Kalanchoe blossfeldiana","interior","Luz brillante",[18,12,8,12],30,[4,9],8,"Riego espaciado."),
P("cactus","Cactus","Cactaceae","interior","Sol directo",[35,18,12,20],0,[0,0],5,"En invierno casi sin agua."),
P("potos","Potos","Epipremnum aureum","interior","Luz indirecta",[10,7,6,8],30,[4,9],10,"Aguanta poca luz. Hojas caídas = falta de agua."),
P("monstera","Monstera","Monstera deliciosa","interior","Luz indirecta brillante",[10,7,6,8],21,[4,9],10,"Limpiar las hojas con un paño húmedo.",[T([4],"Trasplantar si las raíces asoman")]),
P("sansevieria","Sansevieria","Dracaena trifasciata","interior","Cualquier luz",[24,14,10,14],0,[0,0],8,"Casi indestructible. Evita el encharcamiento."),
P("zamioculca","Zamioculca","Zamioculcas zamiifolia","interior","Luz tenue o indirecta",[24,14,10,14],0,[0,0],10,"Almacena agua en los rizomas: mejor quedarse corto."),
P("ficus","Ficus benjamina","Ficus benjamina","interior","Luz brillante sin sol directo",[10,7,5,8],21,[4,9],10,"No moverlo de sitio ni exponerlo a corrientes."),
P("ficus-lyrata","Ficus lyrata","Ficus lyrata","interior","Luz brillante indirecta",[10,7,5,8],21,[4,9],10,"Sensible a cambios de sitio y a corrientes."),
P("gomero","Gomero","Ficus elastica","interior","Luz brillante sin sol directo",[12,8,6,10],30,[4,9],10,"Limpiar las hojas con un paño húmedo."),
P("dracena","Drácena","Dracaena","interior","Luz indirecta",[12,8,6,8],30,[4,9],10,"Puntas marrones: agua dura o aire seco."),
P("palmera","Palmera de interior","Howea / Dypsis","interior","Luz indirecta",[10,7,5,8],30,[4,9],8,"Evitar sol directo y corrientes."),
P("orquidea","Orquídea Phalaenopsis","Phalaenopsis","interior","Luz indirecta",[10,7,5,8],14,[3,10],12,"Riega sumergiendo la maceta 10 minutos y deja escurrir. Nunca agua en el centro."),
P("helecho","Helecho","Nephrolepis","interior","Sombra luminosa",[5,4,3,4],21,[4,9],10,"Necesita humedad ambiental: lejos de radiadores."),
P("cinta","Cinta","Chlorophytum comosum","interior","Luz indirecta",[10,7,5,7],21,[4,9],6,"Puntas marrones: agua dura o aire seco."),
P("calathea","Calatea","Calathea","interior","Sombra luminosa",[6,4,3,4],21,[4,9],12,"Agua sin cal y humedad ambiental."),
P("spatifilo","Cuna de Moisés","Spathiphyllum","interior","Luz indirecta o sombra",[7,5,4,5],21,[3,9],10,"Se queda caída cuando tiene sed y se recupera."),
P("anthurium","Anthurium","Anthurium andraeanum","interior","Luz brillante indirecta",[8,6,5,7],21,[3,9],12,"Humedad ambiental alta."),
P("begonia","Begonia","Begonia","interior","Luz brillante sin sol directo",[8,6,4,6],14,[3,9],10,"No mojar las hojas."),
P("violeta","Violeta africana","Saintpaulia","interior","Luz brillante indirecta",[8,6,5,6],21,[3,10],12,"Riega por el plato y nunca mojes las hojas."),
P("clivia","Clivia","Clivia miniata","interior","Luz indirecta",[14,10,7,10],30,[3,9],5,"Para florecer pide 6-8 semanas de frescor en invierno (8-12 °C).",[T([12,1,2],"Mantenerla fresca y sin abonar para que florezca")]),
P("aspidistra","Aspidistra","Aspidistra elatior","interior","Sombra luminosa",[14,10,7,10],30,[4,9],0,"Muy resistente."),
P("bambu","Bambú de la suerte","Dracaena sanderiana","interior","Luz indirecta",[10,7,5,8],30,[4,9],10,"Agua sin cloro ni cal.")
];
export const OTHER=P("otra","","","exterior","",[8,5,3,5],0,[0,0],null,"",[]);
export const MONTHS=["","enero","febrero","marzo","abril","mayo","junio","julio","agosto","septiembre","octubre","noviembre","diciembre"];
export const POTF={barro:0.85,plastico:1,suelo:1.3};
export const SEASONS=["invierno","primavera","verano","otoño"];
export const LAT=39.47;
/* Máximas y mínimas medias de Valencia por mes: base para saber si el tiempo evapora más o menos de lo normal */
export const NORM=[null,[16,6],[17,7],[19,9],[21,11],[24,14],[28,18],[31,21],[31,22],[28,19],[24,15],[20,10],[17,7]];

