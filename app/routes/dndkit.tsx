import { useState } from "react";
import { DndContext } from "@dnd-kit/core";

import { Droppable } from "./droppable";
import { Draggable } from "./draggable";

export default function App() {
  const containers = ["A", "B", "C"];
  const [parent, setParent] = useState(null);
  const draggableMarkup = <Draggable id="draggable">Drag me</Draggable>;
  const xAxis = [2000, 2001, 2002, 2003, 2004, 2005, 2006, 2007, 2008];
  console.log("parent", parent);
  const columns = {
    gridTemplateColumns: `repeat(${xAxis.length}, minmax(0, 1fr))`,
  };

  return (
    <DndContext onDragEnd={handleDragEnd}>
      {parent === null ? draggableMarkup : null}

      <div className="grid" style={columns}>
        {xAxis.map((unit) => (
          <Droppable key={unit} id={unit}>
            {parent === unit ? (
              draggableMarkup
            ) : (
              <div className="border-l-2 border-black text-sm">{unit}</div>
            )}
          </Droppable>
        ))}
      </div>
      {/* {containers.map((id) => ( */}
      {/*   <Droppable key={id} id={id}> */}
      {/*     {parent === id ? draggableMarkup : "Drop here"} */}
      {/*   </Droppable> */}
      {/* ))} */}
    </DndContext>
  );

  function handleDragEnd(event) {
    const { over } = event;

    // If the item is dropped over a container, set it as the parent
    // otherwise reset the parent to `null`
    setParent(over ? over.id : null);
  }
}
