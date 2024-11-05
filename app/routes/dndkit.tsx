import { useState } from "react";
import { DndContext } from "@dnd-kit/core";

import { Droppable } from "./droppable";
import { Draggable } from "./draggable";
import {
  restrictToHorizontalAxis,
  restrictToWindowEdges,
  restrictToParentElement,
  createSnapModifier,
} from "@dnd-kit/modifiers";

const gridSize = 80; // pixels
const snapToGridModifier = createSnapModifier(gridSize);

export default function App() {
  const containers = ["A", "B", "C"];
  const [parent, setParent] = useState(2004);
  const draggableMarkup = (
    <Draggable id="draggable">
      <div className="z-10 w-80 bg-red-500">Drag me</div>
    </Draggable>
  );
  const xAxis = [2000, 2001, 2002, 2003, 2004, 2005, 2006, 2007, 2008];
  console.log("parent", parent);
  const columns = {
    gridTemplateColumns: `repeat(${xAxis.length}, minmax(0, 1fr))`,
  };

  //TODO: figure out sizing of divs based on viewport width
  return (
    <DndContext
      onDragEnd={handleDragEnd}
      modifiers={[restrictToHorizontalAxis, snapToGridModifier]}
    >
      <div className="flex flex-row" style={{}}>
        {xAxis.map((unit) => (
          <Droppable key={unit} id={unit}>
            {parent === unit ? (
              draggableMarkup
            ) : (
              <div className="w-20 border-l-2 border-black text-sm">{unit}</div>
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
