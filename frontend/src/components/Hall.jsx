import { useEffect, useRef, useState } from 'react';
import { FEATURES } from '../lib/format.js';

// Live servers as the hall wants them: plain numbers in the order of the ten units.
export const toRack = ({ id, name, metrics, prediction }) => ({
  id,
  name,
  risk: prediction.probability,
  values: FEATURES.map((f) => metrics[f.id]),
  push: FEATURES.map((f) => prediction.contributions.find((c) => c.feature === f.id).logOdds)
});

export default function Hall({ racks, selectedId = null, onSelect, view, scenery = false }) {
  const host = useRef(null);
  const hall = useRef(null);
  const pick = useRef(onSelect);
  const latest = useRef(null);
  const [failed, setFailed] = useState(false);
  pick.current = onSelect;
  latest.current = { racks, selectedId, view };

  useEffect(() => {
    let gone = false;
    let made = null;
    // three.js is big, so it is loaded only when a hall is on the page.
    import('../lib/hall.js')
      .then(({ createHall }) => {
        if (gone) return;
        made = createHall(host.current, {
          scenery,
          onPick: pick.current ? (id) => pick.current(id) : undefined
        });
        hall.current = made;
        const start = latest.current;
        if (start.view) made.setView(start.view);
        made.setServers(start.racks, start.selectedId);
      })
      .catch(() => !gone && setFailed(true));
    return () => {
      gone = true;
      hall.current = null;
      made?.dispose();
    };
  }, [scenery]);

  useEffect(() => { hall.current?.setServers(racks, selectedId); }, [racks, selectedId]);
  useEffect(() => { if (view) hall.current?.setView(view); }, [view]);

  return (
    <div className="hall" ref={host}>
      {failed && <p className="hall-failed">This browser cannot draw the 3D hall. Every number on the page still works.</p>}
    </div>
  );
}
