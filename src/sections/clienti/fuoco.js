import React from "react";

const { useEffect, useRef } = React;

/** Un modulo che si apre al posto di un pulsante: aperto, il fuoco va dentro;
 *  chiuso, torna al pulsante. Col mouse e la tastiera va nella casella; col dito
 *  sul riquadro, per non alzare la tastiera sopra una cosa facoltativa. */
export function useFuoco(aperto) {
  const modulo = useRef(null);
  const casella = useRef(null);
  const pulsante = useRef(null);
  const era = useRef(aperto);
  useEffect(() => {
    if (era.current === aperto) return;
    era.current = aperto;
    if (!aperto) pulsante.current?.focus({ preventScroll: true });
    else if (window.matchMedia?.("(pointer: fine)").matches) casella.current?.focus();
    else modulo.current?.focus({ preventScroll: true });
  }, [aperto]);
  return { modulo, casella, pulsante };
}
