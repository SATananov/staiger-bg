import type {CustomContent} from "./model";
import type {Block,BlockKind,Template} from "./blocks";
export function changeTemplate(content:CustomContent,choice:Template|"blank",makeBlock:(kind:BlockKind)=>Block,defaults:Record<Template,BlockKind[]>):CustomContent{
 const blocks=content.blocks??[];
 if(choice==="blank")return {...content,template:undefined,blocks};
 return {...content,template:choice,blocks:blocks.length?blocks:defaults[choice].map(makeBlock)};
}
