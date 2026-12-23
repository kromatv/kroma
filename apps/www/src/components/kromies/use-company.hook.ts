import { useEffect, useRef, useState } from 'react';

const STAYS_GLAD_MS = 1800;

/** Whether someone is there: from the moment they come until a little after they leave, since a
 *  finger leaves as soon as it is lifted. */
export function useCompany() {
  const [inCompany, setInCompany] = useState(false);
  const leaving = useRef(0);
  useEffect(() => () => clearTimeout(leaving.current), []);

  return {
    inCompany,
    onPointerEnter: () => {
      clearTimeout(leaving.current);
      setInCompany(true);
    },
    onPointerLeave: () => {
      leaving.current = window.setTimeout(() => setInCompany(false), STAYS_GLAD_MS);
    },
  };
}
