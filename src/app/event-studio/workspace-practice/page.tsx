import type {Metadata} from "next";
import WorkspacePractice from "./practice";
import "../studio.css";
import "../connected.css";

export const metadata:Metadata={title:"Practise All Pools and Courts | WPU",robots:{index:false,follow:false}};

export default function WorkspacePracticePage(){
  return <main className="es"><div className="es-shell"><WorkspacePractice/></div></main>;
}
