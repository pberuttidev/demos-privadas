// Las demos. `carpeta` es la carpeta ya armada, relativa a C:\Proyectos\demos-rubros (la de seguros vive en ..\seguros).
export const DEMOS = [
  { id: "brio",   carpeta: "dist-demo-completa", nombre: "Brío",   rubro: "Gimnasio",              color: "#e5533d" },
  // La base: el mismo Brío para un gimnasio de musculación, sin turnos (config/demo-base.json, docs/turnos DR-36).
  { id: "brio-base", carpeta: "dist-demo-base", nombre: "Brío base", rubro: "Gimnasio sin turnos", color: "#c8f53c" },
  { id: "eje",    carpeta: "dist-rubro-eje",     nombre: "Eje",    rubro: "Estudio de Pilates",    color: "#7aa6a1" },
  { id: "compas", carpeta: "dist-rubro-compas",  nombre: "Compás", rubro: "Escuela de Danzas",     color: "#d6336c" },
  { id: "alba",   carpeta: "dist-rubro-alba",    nombre: "Alba",   rubro: "Yoga y Meditación",     color: "#e0a458" },
  { id: "pausa",  carpeta: "dist-rubro-pausa",   nombre: "Pausa",  rubro: "Masajes y Bienestar",   color: "#8e7dbe" },
  // Demo PERSONALIZADA con el nombre de un productor real (privada: solo detrás de este login). Se arma en ..\seguros
  // con: node scripts/build.mjs --negocio falcioni --modo demo --salida dist-demo-falcioni
  // Turnos (barbería y centro de belleza): se arman en ..\turnos con
  // node scripts/build.mjs --negocio <demo-barberia|demo-belleza> --modo demo --salida dist-demo-<fuelle|nacar>
  { id: "fuelle", carpeta: "../turnos/dist-demo-fuelle", nombre: "Fuelle", rubro: "Barbería (turnos)", color: "#c9a25a" },
  { id: "nacar",  carpeta: "../turnos/dist-demo-nacar",  nombre: "Nácar",  rubro: "Centro de belleza (turnos)", color: "#d9a3b4" },
  // Tienda de ropa (Tendal, ficticia): se arma en ..\ropa con node scripts/build.mjs --negocio demo-ropa --modo demo --salida dist-demo-ropa
  { id: "tendal", carpeta: "../ropa/dist-demo-ropa", nombre: "Tendal", rubro: "Tienda de ropa", color: "#b5562f" },
  // Clínica odontológica (Tilo, ficticia): se arma en ..\odontologia con node scripts/build.mjs --modo demo --salida dist-demo-tilo
  { id: "tilo", carpeta: "../odontologia/dist-demo-tilo", nombre: "Tilo", rubro: "Odontología y ortodoncia", color: "#ff7a66" },
  { id: "falcioni", carpeta: "../seguros/dist-demo-falcioni", nombre: "Falcioni", rubro: "Seguros (Roberto Falcioni)", color: "#F18815" },
  // Demo PRIVADA del sitio institucional del Centro Español (club real, noindex). Se arma en ..\clubes con
  // node scripts/build.mjs --negocio centro-espanol --modo demo --salida dist-demo-centro-espanol (clubes/README.md, A6).
  { id: "centro-espanol", carpeta: "../clubes/dist-demo-centro-espanol", nombre: "Centro Español", rubro: "Club (sitio institucional)", color: "#c8102e" },
];
