export function Campo({
  nombre,
  etiqueta,
  tipo = "text",
  requerido = false,
  patron,
}: {
  nombre: string;
  etiqueta: string;
  tipo?: string;
  requerido?: boolean;
  patron?: string;
}) {
  return (
    <div className="mb-3">
      <label htmlFor={nombre} className="etiqueta">
        {etiqueta}
      </label>
      <input id={nombre} name={nombre} type={tipo} required={requerido} pattern={patron} className="campo" />
    </div>
  );
}
