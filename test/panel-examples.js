import { initial, column, node } from "../src/model.js";
export const mobile = "(max-width: 760px), (pointer: coarse) and (max-height: 540px)";
export const loadPosition = () => 0;
export const savePosition = () => {};
export const persist = async () => {};
const {sample,theme} = JSON.parse(window.name);
window.demoStorage = {getItem:()=>theme,setItem:()=>{}};
window.addEventListener("message",event=>{
  if(event.source===parent && ["light","dark"].includes(event.data))
    document.documentElement.style.colorScheme=event.data;
});
const range = n => Array.from({length:n},(_,i)=>i+1);
const paragraph = text => ({type:"paragraph",content:[{type:"text",text}]});
const doc = (...content) => ({type:"doc",content});
const long = "Planejamento".repeat(22);
const tasks = {type:"taskList",content:range(50).map(i=>({
  type:"taskItem",attrs:{checked:i%3===0},content:[paragraph(i===2 ? long : "Revisar a etapa "+i)]
}))};
const heading = {type:"heading",attrs:{level:3},content:[{type:"text",text:"Próximos passos"}]};
export async function start(){
  const data=initial();
  const design=data.book.cols[0].items[0].items.find(n=>n.title==="Design");
  const photos=range(150).map(i=>node(i===1?long:"Fotografia "+i,"file"));
  const cases=[
    design,
    node(long,"word",[],doc(paragraph("Anotações da oficina"),paragraph(long))),
    node("Preparação da oficina","item",[],doc(paragraph("Selecione uma tarefa para editar o texto."),heading,tasks)),
    node("Acervo fotográfico","item",photos,doc(paragraph("Coleção de fotografias para a exposição."))),
    node("Revisão de portfólios","item",photos.slice(0,24),doc(paragraph("Alterne entre as abas ou arraste para reordenar."))),
    node(long,"item",photos,doc(paragraph("Anotações da oficina"),paragraph(long),heading,tasks))
  ];
  const item=cases[sample];
  let root=item;
  if(sample===5)for(const i of range(12))root=node("Grupo "+i+" "+long,"item",[root]);
  const col=column("Exemplos",[root]);
  data.book.cols=[col];
  data.book.name="Demonstração";
  return {...data,version:"demo",closed:root===item?[]:[root.id],selected:item.id,active:col.id,
    tabs:[...(sample>=4?photos.slice(0,24).map(n=>n.id):[]),item.id]};
}
