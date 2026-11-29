type FichaBuscable = {
  id: number;
  titulo?: string | null;
  cliente_nombre?: string | null;
  direccion?: string | null;
  distrito?: string | null;
};

const normalizar = (texto: string) =>
  texto.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

/** El número se busca completo, con o sin # y ceros iniciales. */
export function coincideBusquedaFicha(ficha: FichaBuscable, termino: string): boolean {
  const consulta = normalizar(termino);
  if (!consulta) return true;
  const numero = /^(?:ficha\s*)?#?\s*(\d+)$/.exec(consulta);
  if (numero) return ficha.id === Number(numero[1]);
  return [ficha.cliente_nombre, ficha.titulo, ficha.direccion, ficha.distrito]
    .some(texto => normalizar(texto || "").includes(consulta));
}
