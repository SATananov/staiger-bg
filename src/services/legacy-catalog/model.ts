import type { Locale } from "../../config/locales";
import { localizeLegacyTitle, localizeLegacySpecification } from "./localization.ts";
import type { CatalogKind, Machine, MachineImage, MachineSpecification } from "../../types/equipment";
export const IMAGE_DIGEST = /^[a-f0-9]{64}$/;
const UUID = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const CODE = /^M09-\d+-[RS]$/i;
export type LegacyPhoto = {main:string;thumbnail:string;width?:number;height?:number};
export type LegacyOffer = {id:string;code:string;title:string;category:string;kind:CatalogKind;images:LegacyPhoto[];specifications:MachineSpecification[]};
export type LegacySnapshot = {schema:1;mode:"local-legacy-preview";createdAt:string;categories:{slug:string;name:string;sort:number}[];offers:LegacyOffer[]};
function object(v:unknown):Record<string,unknown>{if(!v||typeof v!=="object"||Array.isArray(v))throw Error("Invalid legacy preview object");return v as Record<string,unknown>;}
function text(v:unknown,max:number):string{if(typeof v!=="string"||!v.trim()||v.length>max||/[\u0000-\u001f\u007f]/.test(v))throw Error("Invalid legacy preview text");return v;}
function array(v:unknown,max:number):unknown[]{if(!Array.isArray(v)||v.length>max)throw Error("Invalid legacy preview array");return v;}
function matching(v:unknown,re:RegExp,max:number){const s=text(v,max);if(!re.test(s))throw Error("Invalid legacy preview identifier");return s;}
function dimension(v:unknown):number|undefined{return typeof v==="number"&&Number.isInteger(v)&&v>0&&v<=20000?v:undefined;}
export function parseLegacySnapshot(value:unknown):LegacySnapshot{
  const s=object(value);if(s.schema!==1||s.mode!=="local-legacy-preview")throw Error("Unsupported legacy preview snapshot");
  const categories=array(s.categories,100).map(v=>{const c=object(v);return {slug:matching(c.slug,SLUG,120),name:text(c.name,240),sort:typeof c.sort==="number"&&Number.isFinite(c.sort)?c.sort:0};});
  const catSlugs=new Set(categories.map(c=>c.slug));if(catSlugs.size!==categories.length)throw Error("Duplicate legacy category");
  const identities=new Set<string>();
  const offers=array(s.offers,1000).map<LegacyOffer>(v=>{const o=object(v);const id=matching(o.id,UUID,36),code=matching(o.code,CODE,80),category=matching(o.category,SLUG,120);const kind=o.kind;if(kind!=="sales"&&kind!=="rentals"||!catSlugs.has(category)||identities.has(`${kind}:${id}`))throw Error("Invalid legacy offer scope");identities.add(`${kind}:${id}`);
    const images=array(o.images,150).map(v=>{const i=object(v);return {main:matching(i.main,IMAGE_DIGEST,64),thumbnail:matching(i.thumbnail,IMAGE_DIGEST,64),width:dimension(i.width),height:dimension(i.height)};});
    const specifications=array(o.specifications,200).map(v=>{const p=object(v);return {key:matching(p.key,UUID,36),label:text(p.label,100),value:text(p.value,300),unit:p.unit===null?null:text(p.unit,30)};});
    return {id,code,title:text(o.title,240),category,kind,images,specifications};});
  return {schema:1,mode:"local-legacy-preview",createdAt:text(s.createdAt,50),categories,offers};
}
export function photoImage(photo:LegacyPhoto,alt:string):MachineImage{return {src:`/api/legacy-catalog-image/${photo.main}`,thumbnailSrc:`/api/legacy-catalog-image/${photo.thumbnail}`,alt,width:photo.width,height:photo.height,demo:false,variant:"legacy"};}
export function offerMachine(o:LegacyOffer,locale:Locale="bg"):Machine{const title=localizeLegacyTitle(o.title,locale);return {id:o.id,slug:o.id,title,categoryId:o.category,kind:o.kind,specifications:o.specifications.map(s=>localizeLegacySpecification(s,locale)),images:o.images.map((p,i)=>photoImage(p,`${title} · ${i+1}`)),documents:[],isDemonstration:false};}
export function selectOffers(snapshot:LegacySnapshot,kind:CatalogKind,category?:string,q="",sort="",locale:Locale="bg"):LegacyOffer[]{const term=q.trim().slice(0,120).toLocaleLowerCase(locale);const found=snapshot.offers.filter(o=>o.kind===kind&&(!category||o.category===category)&&(!term||`${o.title} ${localizeLegacyTitle(o.title,locale)} ${o.code}`.toLocaleLowerCase(locale).includes(term)));return sort==="title"?found.sort((a,b)=>localizeLegacyTitle(a.title,locale).localeCompare(localizeLegacyTitle(b.title,locale),locale)):found;}
export function imageDigests(snapshot:LegacySnapshot):Set<string>{return new Set(snapshot.offers.flatMap(o=>o.images.flatMap(p=>[p.main,p.thumbnail])));}
export function pageOffers<T>(items:readonly T[],pageInput:unknown,size=24){const pages=Math.max(1,Math.ceil(items.length/size));const n=typeof pageInput==="string"&&/^\d{1,6}$/.test(pageInput)?Number(pageInput):1;const page=Math.max(1,Math.min(pages,n));return {page,pages,total:items.length,items:items.slice((page-1)*size,page*size)};}

// Human visual review of 253 supplied legacy thumbnails, 2026-12-16.
// Keys are scoped to kind/category/offer code/content hash; this is not database approval.
const reviewedPhotoKeys = new Set<string>(
[
  "rentals:forklifts:M09-393-R:b0ea05c8b8c238b6063e5a0270e44d903da2a4b41e07ce2b5a2de083820bceac",
  "rentals:forklifts:M09-393-R:759cee7860bc624287ec237dcb4ebd3d881f04a1e1d5aafd0433ea6b084dcce9",
  "rentals:forklifts:M09-393-R:bd977520fae16dbbd8dd11638c27dd7308b514b60219ab31acdec74fab44f1d0",
  "rentals:forklifts:M09-395-R:a48888a4586c90efcf320d0473f1d4d13837203d005236d2b4095c70ddd8bcd3",
  "rentals:forklifts:M09-395-R:45bb0141a027cdb6d8cfa4967c732c8c77754ceacd9f5084cd86074313c581a2",
  "rentals:forklifts:M09-395-R:3b2682bed08dc0ffa32d686aa138a0844cafae4fccca3a4600d42ab72938f6a1",
  "sales:cars-and-suvs:M09-225-S:61b5525f803282cbb4ec5f72c768770b8716a49931fb472a629e88875718e61f",
  "sales:cars-and-suvs:M09-225-S:f8cb4fd34fb2c714ef7f27d02166875fcb65bd149737f699c5323091fbc0f95c",
  "sales:cars-and-suvs:M09-225-S:935e5e650b5f218d12d69890906d6fabeac996405de87b4d00a26c52e03e9f6f",
  "sales:cars-and-suvs:M09-427-S:76243993b3331c1b8d09a56c96f73cb949a0e8bf4347c0e792d42dd13c9412ab",
  "sales:cars-and-suvs:M09-427-S:cd86816053c3f44ba84df281a7550cd2338352c1b8747396c190991400343891",
  "sales:cars-and-suvs:M09-427-S:65a2021f6b5de430ff617659f48d2780fe14448f788b51d7051a7749bea1c45d",
  "sales:cars-and-suvs:M09-612-S:c52f00e13b827b9952d180637686b5997a53bf2d1af49c5f92405c1866dd8d06",
  "sales:cars-and-suvs:M09-612-S:6040548fe806057380b9a6eb1376ed726bb3bfa81fbd0b44378f7e653a30d2be",
  "sales:cars-and-suvs:M09-612-S:a06aa18820edb0562648185d7232b91a272a5c29c6cb17472c9d6f714298af4c",
  "sales:cars-and-suvs:M09-684-S:52474b8fe29ec68228c119714eb9a17aba4531ac737752b8d92408a45fc3ece7",
  "sales:cars-and-suvs:M09-684-S:54502b49fcb01a5779180e54df20820936eb766ed71a65acd17d9be9ed3361a8",
  "sales:cars-and-suvs:M09-684-S:83cd8d19f06fff011b0e3d987e1c43cceaedcf7731edba78b8f95bd6aa0d2b12",
  "sales:cars-and-suvs:M09-689-S:99f0d6d962e0a54533276a20104f34aec536331d0f63946e5b0991fd0ec5072d",
  "sales:cars-and-suvs:M09-689-S:7466f2251bb5841f51ce13f5309b88dc781b2fff16f000f08d5d9475de0736e0",
  "sales:cars-and-suvs:M09-689-S:5ab29fa198469ea6a78d0b4137c6128527c8952513d42f492b02242442acd95f",
  "sales:cars-and-suvs:M09-743-S:3a538ad9608c02df3b22af3f683ae92dde6f39a71426af237391913c333fb42b",
  "sales:cars-and-suvs:M09-743-S:48c7c69bbeb7345cd2710607cab3a5b612d5e5edefb5e53f280377041ff0650c",
  "sales:cars-and-suvs:M09-743-S:d5353309e2b9a9d3c292f4e0a9b62423040eee302b0b2b767758a452735a83ce",
  "sales:compressors:M09-786-S:ab57d155561d24380f2bdc9b094bdb1b633df57e38c04b0ca92b13fdd9df1a05",
  "sales:compressors:M09-786-S:4ae8a5673800d4b0ffaeb8fd1b9b822761d76d89f13b34525645826cdb139cd2",
  "sales:compressors:M09-786-S:34717eb2c54876a66b8b8a9f3444da9580ecd68bd43477d104b21cc9a9e66d76",
  "sales:containers:M09-765-S:0007b8badfa6af2045311e860d312026799e5b9c2451f09a7787fa68a60494c3",
  "sales:containers:M09-765-S:f3c3b23d372ca352ef45534b196bb1db3e106afcb1865bd54ba8df6e020e2a50",
  "sales:containers:M09-765-S:040fb087677d2c099e0eafb2e8b0181ff36e1b883f62b53b4f3b9ab6b2abee15",
  "sales:forklifts-and-other:M09-424-S:c90e147a39174ce3a398b51745cfaeda7b61307c93bb219f29520545de8f0084",
  "sales:forklifts-and-other:M09-424-S:8c50935785a40e44913cb8c32d98751cdcf5f33ec730bf86b5c287e78d7d188b",
  "sales:forklifts-and-other:M09-424-S:9bfabe01364b3a2abffc9427d9260d5cf38f26b0f62b51ba65d844b765f7fd2d",
  "sales:forklifts-and-other:M09-431-S:bfd6e0ca53e7dcf68f2a3a2f8ecb5b1de1cd417972d6cf8a892eeb6ef093dc7c",
  "sales:forklifts-and-other:M09-431-S:00a79a9d295038f3cb97fbe71a4741931827b3fc580bd775f6f078fa642c2a12",
  "sales:forklifts-and-other:M09-431-S:47becb8c763c5d878b718bbcc89f2da98a995b083282cc7adb395666314e37dd",
  "sales:forklifts-and-other:M09-596-S:ca343ce4b91b005f03ef24d7a67802a0020aa7280d42354eed059ca1b20b9581",
  "sales:forklifts-and-other:M09-596-S:cd0125c5a9892125c3afa7f2981ef5c6dc447ad2c007fcc76bb834dac50c091f",
  "sales:forklifts-and-other:M09-596-S:f131c58769f8c4c05e8d899be2860082c1b003c85c9b35d29ac6d03a846334cd",
  "sales:forklifts-and-other:M09-624-S:a65e9dc69004dd21536cad676d73ebd1a0938fa3b54ed50972bb5ecf94f5163d",
  "sales:forklifts-and-other:M09-624-S:95e92138b5ff7adc8fdbc79818f3eb08a616f41a6f597cb4d76b2d2163badcfc",
  "sales:forklifts-and-other:M09-624-S:a18029399006093bda5543ebc0515dad3c013ac69634e3d2518995ca4c1f7037",
  "sales:forklifts-and-other:M09-677-S:0007b8badfa6af2045311e860d312026799e5b9c2451f09a7787fa68a60494c3",
  "sales:forklifts-and-other:M09-677-S:f3c3b23d372ca352ef45534b196bb1db3e106afcb1865bd54ba8df6e020e2a50",
  "sales:forklifts-and-other:M09-677-S:040fb087677d2c099e0eafb2e8b0181ff36e1b883f62b53b4f3b9ab6b2abee15",
  "sales:forklifts-and-other:M09-708-S:3ebe29c24ac99ebc815f8b6de1855f39271f898b2ae81771543feb3a38b6c54e",
  "sales:forklifts-and-other:M09-708-S:d430971011840e87e4e4a745e10f1d9c098a58eee5e110c51dcf591e758ea9d3",
  "sales:forklifts-and-other:M09-708-S:2fba5074b26274db45be836638585bd3ff0d83ac738acebae9ac4427acd7fc3e",
  "sales:mobile-cranes:M09-593-S:48b76512603384dbb8e8e5a7665e1014e240508db483666518420cd37d5e2039",
  "sales:mobile-cranes:M09-593-S:8182c0a975b20ab61927519813e9fce91e066a7cc304fbfe56a60e3c513b0b42",
  "sales:mobile-cranes:M09-593-S:16590a62eed2f38b33f74250f9c5373b7717a9428072ad2eb60fd62c95f6a0a8",
  "sales:mobile-cranes:M09-678-S:2f68fe4a53aa5067792f4279535c2841f174ca395eee3a512f78ec6baf32dad4",
  "sales:mobile-cranes:M09-678-S:05ca2a9ff1cefeda577c300a79c51a7003acea0c40ec1938898ab0252e92c790",
  "sales:mobile-cranes:M09-678-S:57de0a5b7ccd308ab34136bcc0f6d87d5969119221167f66991fc431cf1e2436",
  "sales:mobile-cranes:M09-690-S:82bb6a5c3c571c21c83fb061c682e6706ac1967153e86b3b10e8acc576c2637b",
  "sales:mobile-cranes:M09-690-S:0606c4e4dd52fb15e0007b680c5dd24af5c62bb1555267a0eec1893dc674dd33",
  "sales:mobile-cranes:M09-690-S:efddc314e01a093fbc5a783d79798dfd8a83124ba96a2aa8cd2eb4fb61ce9cfb",
  "sales:mobile-cranes:M09-782-S:fa49618ab6dd90d634d76818990e6b4f23062fcb2a6bc7f728f741e418dd9d67",
  "sales:mobile-cranes:M09-782-S:f302ba431c26e68859af5502b023367bd9103d8e291185dd6ea045ed1c20bd5b",
  "sales:mobile-cranes:M09-782-S:218505cee9ac02f4ac88bf2bba45df6a5946a13e610b2765ad0cfd98474c3b83",
  "sales:scissor-lifts:M09-162-S:13978e0c33048e7f40d1fd39f27349c7791515c00a1eaa79f05defd3a42ccafb",
  "sales:scissor-lifts:M09-162-S:99a513ad7363b1e5d8d9b755351f7a0288c4884ed83caecefec0472079111264",
  "sales:scissor-lifts:M09-162-S:2eff4b002ae7fbd1932df8f48cc79a0cac5f1d712f8c29953364bf4386173017",
  "sales:scissor-lifts:M09-172-S:62706afb2c1de2b6d7d5c2ec6f4e5404794dc061b4fe34c22cb51177e6c7d55c",
  "sales:scissor-lifts:M09-172-S:01fa1aa5821ad410f54fdbacc4822e730540614ffea221a8f9b49b0ca091c109",
  "sales:scissor-lifts:M09-172-S:664fbc1b4ac5b4f16d347dd503bd022df6199ebe475fe632b4b7cc8c3eeef887",
  "sales:scissor-lifts:M09-188-S:12fff07edb23618ddd44176f3a90ffdbe60c49add76d9834b4da12d4687529b9",
  "sales:scissor-lifts:M09-188-S:fe0576d7ed1b46489936df5c09756c5879f30bda8a786bab2a3af2857fc69d80",
  "sales:scissor-lifts:M09-188-S:267e5101f234b2fa1f02b6f841adf805c25d73262490f31d98de6a5294f1ac08",
  "sales:scissor-lifts:M09-191-S:15c42d2e4e2c132d817d1a8be11aa8ad6051f595c2ed40ef8df992715ed4d552",
  "sales:scissor-lifts:M09-191-S:d40f924d5beddf5b4c33d9683de54a17c679a0addcbcd96de467e6f1c294f129",
  "sales:scissor-lifts:M09-191-S:1b8f801f45f695c2e3887032ed91ccf9ea04b1757feb070eb1bdb9b370034fd1",
  "sales:scissor-lifts:M09-197-S:138a8b5298bfb595fa422f5e138394bb05386852a45f29790f8fe27d2aa3fdb2",
  "sales:scissor-lifts:M09-197-S:a7227e6f32dfc655e1f67c63cbe1c74e25de40990f685bb87875178288f2357c",
  "sales:scissor-lifts:M09-197-S:eedce624ce90600e30554ed3d7a89a1c843359c6bef90db51957270d87301021",
  "sales:scissor-lifts:M09-207-S:97968ba821512b1ee34a3b114c949acc563162b6ed9f3ca5697e76527d4503ee",
  "sales:scissor-lifts:M09-207-S:0eb07bdec989f28b35337f98c830e14ab538530cdb7700ae10c8e49c0dbde829",
  "sales:scissor-lifts:M09-207-S:4cd6ec2bc79c8cb4a0308a9eade139d4d398e2f4f5b1b32c76ff9e86bbb37193",
  "sales:self-propelled-platforms:M09-128-S:d7f874ef4e70bb980ce58764cbac5ca78e43bdf59a2d13cbee2f1d6cf4468311",
  "sales:self-propelled-platforms:M09-128-S:5fe26007824f705e0e417511b8054208a64a4e9e8771f9983c0af12737d3dba4",
  "sales:self-propelled-platforms:M09-128-S:e90134720ccd66f1e9b7258072bf85564b4ecb4828782609f02a9b5af3971e15",
  "sales:self-propelled-platforms:M09-129-S:1bb192fe7fa4db09f139fcbba48524ef73bd63b4e68cc9a17ecd5b43c2e994c2",
  "sales:self-propelled-platforms:M09-129-S:e9f068c20cd3daffe62c5efcaa48853d6445306477ac66d57998e43d8dd11996",
  "sales:self-propelled-platforms:M09-129-S:17fb4964f9ec224c08f81cbe281693cc30dc97df098118b59d80c6bb00d0588c",
  "sales:self-propelled-platforms:M09-167-S:b55358ed2bde45419c5140d59dd5a2920a7daa6e4a72584e9f4590d7b88c4c01",
  "sales:self-propelled-platforms:M09-167-S:24d433c24b9283f91d1df3cee04136452b8e4b995c09fe46f233ef9be39746ba",
  "sales:self-propelled-platforms:M09-167-S:c446b5c4436a78f2b378ba2d3436f77e51acfa10dd4c96a7bc4345fb1e73e60a",
  "sales:self-propelled-platforms:M09-193-S:36acfc132dc64bf12bd22b512503889105871a647d85cff041c68b2e12b16ff8",
  "sales:self-propelled-platforms:M09-193-S:66a89665540d05856522d6baf58a59742e42e86f2fc2cfa60cb9c89517af8c76",
  "sales:self-propelled-platforms:M09-193-S:8d60205a1cbe55df758618d20595cbdc1a0321561d4574f252463335a4bf4632",
  "sales:self-propelled-platforms:M09-196-S:b6b7d97954525ee3410715b917a5f1346fecf9ac98bccef6483f5395c3bc56ed",
  "sales:self-propelled-platforms:M09-196-S:f50a8696997def3ad810b22d9dc4f81a525155a208c20e4551f20210b2224670",
  "sales:self-propelled-platforms:M09-196-S:f0f9fc822a29bad082cb6428e76c37bf2baf514d29ca8712989411817d0e62a1",
  "sales:self-propelled-platforms:M09-213-S:1791daba49b0875222c0e062132eabbb4b2efa92994e40e7254f590399aee8a4",
  "sales:self-propelled-platforms:M09-213-S:7072682d4711d21353e508b4fcb9420512fd1cb396a7fb25025cbafc14c2dc38",
  "sales:self-propelled-platforms:M09-213-S:d76a1f6c1ab3e10dbdcbf652e0aeb6db7abebcfe0edf1a9556f112cc0c4b5c37",
  "sales:telehandlers:M09-205-S:0880cfb75574066a86bd7f0254747a5d5f134e860522a961d2a38762156a4fd5",
  "sales:telehandlers:M09-205-S:54eb3c0a9743dba9f9c8468b588af08686795681b29f9bd2c68fedc0b053e55f",
  "sales:telehandlers:M09-205-S:b6cfb168592041931e8f7378319420a0a3f4af9128805e63faa6d5075d1e0785",
  "sales:telehandlers:M09-248-S:926102763538f49114ca5f1b1721dedf104e1da64cd09dbd0bed62ad7685615c",
  "sales:telehandlers:M09-248-S:a87dedd70d98087c410cb88b46515686f6e3559437d211706f243bad0a2cff24",
  "sales:telehandlers:M09-248-S:768cf0924975c56a500b751696d60dd6c97c8b368e4b506334c2c8519aee062d",
  "sales:telehandlers:M09-332-S:cebd98b0d4f595733eee7a926e4c8dbf7c4139758b5ffe054d91566a2226ce47",
  "sales:telehandlers:M09-332-S:17e73471f7b58d7b5f01d08693e26c69a637a22c690f6daec2006be3afbb6083",
  "sales:telehandlers:M09-332-S:88572398ef546bbb2df8cb81a81c7eefff992aa0387055e612833a2c530fc3dd",
  "sales:telehandlers:M09-415-S:fcc6608f4fa305bb701819b86b4c4a60f302ab3ba983d657f93b318ee92064d1",
  "sales:telehandlers:M09-415-S:006b8a44b4f5a0f0eafb5d4413261ba6af7a602f2a61f434e372cac36dbe07a8",
  "sales:telehandlers:M09-415-S:5031396c60e41929827f496cfa854cb0dbb904ec566e77170fa8c1ac7efea0b9",
  "sales:telehandlers:M09-538-S:03c5a82c2c4b7802b07889ba8ae1123a4e22560d02143653ea822ed0efe87989",
  "sales:telehandlers:M09-538-S:2bbb6b2ee46aa58260c4a092e93e46d15373daf7c3cc4002c3760ba23f5819dc",
  "sales:telehandlers:M09-538-S:a5b213fb25d759114ac2039113a93053360a2d3aa6296547b70742131ef6d8ed",
  "sales:telehandlers:M09-539-S:2a09da2cbef26a96035ca817985791902e494e7abcab1cf0ab2bde368a81db01",
  "sales:telehandlers:M09-539-S:5b9a1f11ee8c490367819829598faa7d1d1597c99a6ec2a2ce981aed4da50ae3",
  "sales:telehandlers:M09-539-S:108af824fa8b48576514f5ea446f6b84eef051ca3e116a2cd7b2fd8475290663",
  "sales:tracked-platforms:M09-231-S:dd52b1406505de2e8b16dd4ae3fb69a5a857a3cfeb08c3de9950381eb668ac12",
  "sales:tracked-platforms:M09-231-S:a387e5c8b4b2564c36c3b3e83cacfdb2fe469097e461ede24ba22c161b8ae366",
  "sales:tracked-platforms:M09-231-S:b20268df7f5445d3c8435775e9e4068cc08f110fa41f2eeda4ecdcc4986ec76a",
  "sales:tractor-units:M09-166-S:f04f3cd23462798b2fd7df6d1e87d75f0ee8eee60c43236acaf91ce3f6ef11aa",
  "sales:tractor-units:M09-166-S:671e8580fbee7aa5303d8dfced50ea4094e6b32ab3f4e5a71796c368cfced302",
  "sales:tractor-units:M09-166-S:b93271c5223819b642647c3e75ab16195b370532d5095d970fd6e6a625236afa",
  "sales:tractor-units:M09-402-S:4e2bbe1e17e05c266f4a4b5271cabd85dda836fa4fe85075a8e754804fb1a66b",
  "sales:tractor-units:M09-402-S:9b6aff91607ca5561ce9c4043ab64d7ea4884f1fbdd1d091e74e1358be82db8c",
  "sales:tractor-units:M09-402-S:9993b1a2477652f4fa6099c93d6e36b0da5a32055e605b2c5ba9b5f7947c1ad2",
  "sales:tractor-units:M09-648-S:cf8544f6dd00311333619632216db15185abc33b8e690ddc2fe2d1c1b57900d4",
  "sales:tractor-units:M09-648-S:bd8a229d866811e8f0c79f6af451ce3fe6e0370ae955ee3faa71f798454c9d71",
  "sales:tractor-units:M09-648-S:c1e41a7a55a1ac1a7605b7676ca4661a09cfb117c1c4611026d16269dfda165f",
  "sales:tractor-units:M09-700-S:63d6a26afa28e772acd7212b267978b4c98d372bf1acf800af63ad2800df6a2d",
  "sales:tractor-units:M09-700-S:983b3936fc1df3df4884e65ea45869b8ec43971907efb289ecf7c969aafd6de8",
  "sales:tractor-units:M09-700-S:4aa46d42684dd2c84682340a3b7ff06b8ad8f4cc055fbe26e2f8f168bda09ad1",
  "sales:tractor-units:M09-716-S:14b130d73fbe86770fbbb294cc6be6cb40caefaa65883070514544f216fe6610",
  "sales:tractor-units:M09-716-S:02d6ccf269f76d06fe5c5cb34d542c108e85c31138372bd0692efd3bc88b6bdc",
  "sales:tractor-units:M09-716-S:d4ff0f413d36009589cc0c24612f506a48ddcbc0bb434615550f93dd5b0aaf78",
  "sales:trailers:M09-464-S:bbff879306201c55564b92bd46fe5e606b38bad70fecbf59cbf9b44d9adeb0e5",
  "sales:trailers:M09-464-S:ea8d2f1e482753e7939dd490d4fd6592bb93d3f0346620ec79556dd172708312",
  "sales:trailers:M09-464-S:cff4b049d88eb7c1985115e82c5f2111fbebf9fb19708f50d9a16ab3546d0be9",
  "sales:trailers:M09-607-S:dfaaafb780d0f9b7b1183ae18167b74ca27c7d5d370b2cb8d8ffbd435dde82a8",
  "sales:trailers:M09-607-S:c5e7fd934e16810c07f1bb67659ee43ef475f3654447b5134007fbaeca839f74",
  "sales:trailers:M09-607-S:51a195a7fac5edd81a1335547da75e7757e800f82f5342c3870c525547a827bd",
  "sales:trailers:M09-620-S:f1c736d813c85d8678e402653acf75aeb4b1109d636ea591a6964a809a431014",
  "sales:trailers:M09-620-S:1b5df630e1162fb8aefa89534a60e9b1f855da9081b35689bca8a5bccecc9249",
  "sales:trailers:M09-620-S:9c3693c731585c0e18ccdb9f19e15c99c6002f770f6f65e2ddee71fe7acf2c0d",
  "sales:trailers:M09-632-S:d8cfd11651081df5f939ec2520849b668d36c23b1114953ea788dedd94fdfc4b",
  "sales:trailers:M09-632-S:8fa96f7963df0e52fb7a63dab7abba1de9d9fddcab5752785e65635c015a33ba",
  "sales:trailers:M09-633-S:d8cfd11651081df5f939ec2520849b668d36c23b1114953ea788dedd94fdfc4b",
  "sales:trailers:M09-633-S:cc464b896ff332ab5ce2f25b6d141e5f3fe16dc73dd9f670575dcf690a300045",
  "sales:trailers:M09-633-S:297b56198fcd12d2ae48c4e603e056a06a92b76406398fe18f6d97624c7dff4b",
  "sales:truck-mounted-platforms:M09-169-S:6c35d36aeae9db09fbcf55ad7bc90cd0917cc050292e79847cdea380271372e0",
  "sales:truck-mounted-platforms:M09-169-S:f466d404060210b167980e33187b07ec386c9858937f21a89615e9c876816510",
  "sales:truck-mounted-platforms:M09-169-S:882274c1a0d2f3f6b82618af053440d06c78819bbe88fedc3456122a409f7160",
  "sales:truck-mounted-platforms:M09-588-S:240833a78e8e6c64fdd8431e9b1dbe33ed7c662978262336759af5950113d9a9",
  "sales:truck-mounted-platforms:M09-588-S:df54550c972d8612e0a93c5657a45b2029ba3503b70a29b63b0ad8000d1680a6",
  "sales:truck-mounted-platforms:M09-588-S:18bedb3da240803494b9a062fd34c0ebf2772442e551075d9dc71cfdb54ecb82",
  "sales:truck-mounted-platforms:M09-590-S:3563d67390299e514777f36ed9dbc500a76540719922abcbaa77ad75c0b5450a",
  "sales:truck-mounted-platforms:M09-590-S:ef41c899f4f500fe0377e70a296644f3449dbcae3fdff6da575261bd3d443119",
  "sales:truck-mounted-platforms:M09-590-S:d4b2ba5d19c98236d36ddea497efbde2e7260088d206e443ededad60ece29004",
  "sales:truck-mounted-platforms:M09-626-S:978fe8541b93e00f56ac74989e98901a18a34a4aeebbc4395187371912c831a4",
  "sales:truck-mounted-platforms:M09-626-S:6fb03ed25f1316ea6a5e1f821f51d8816859cdc8c882a1074fe8bf254ac6925f",
  "sales:truck-mounted-platforms:M09-626-S:55b7985f5ca19ba2df51317c215f042ec53d80a85843170ada09615c0bf54ae1",
  "sales:truck-mounted-platforms:M09-649-S:1ce98150d6bc38fae44b75b19a9592cbc80b2381f7fa9474cfe27d4d3dbd1195",
  "sales:truck-mounted-platforms:M09-649-S:e0cd05ad35e93aa0b3107c666481e2f5b0c4d48c4564b9a8d619b98231b48299",
  "sales:truck-mounted-platforms:M09-649-S:7f449b9ab871365e0bb084989d8901f0d35dea9abf8190785076849c12127384",
  "sales:truck-mounted-platforms:M09-663-S:e4a7f9bdc3e18515a26ccb5f76bdcf57c1f464d374c42134757241b326484d2b",
  "sales:truck-mounted-platforms:M09-663-S:cc20bb3600abd4cbfe80375c38db3375f4d52f51047a9d67f95aa86cb9b477e2",
  "sales:truck-mounted-platforms:M09-663-S:17b9c25c471c3cabafc09cdff09d70c7ca7c4e1fd70d932bbd630f68b1045d4f",
  "sales:trucks:M09-374-S:24099f3f28ac6434071f551bd11a7c6667c5736793ab7222f3f098a1b7d3b362",
  "sales:trucks:M09-374-S:ba642da468187f1401644693038fa77cc2574da882ec816d27a3de5bf9cb866a",
  "sales:trucks:M09-374-S:9d9cdc013673064e6be850694494214305ad715c10d9679353cf14729ad27a72",
  "sales:trucks:M09-548-S:ab3f83088c9a069e9db7fc173b0e49d6495d13c751279e6f0c871984ad9dbab6",
  "sales:trucks:M09-548-S:b4c0f1d7bf357ff4c36aefe5569c65de131c40d58ca8853f72c14d24e1b7685b",
  "sales:trucks:M09-548-S:a4c9ead7ba64fc52cc313c39e6a4e41c5da687cd5468befb38fdaa02e0bf6ad0",
  "sales:trucks:M09-630-S:14a243b64c578ae6fb216e063abcb6884c8eaf9adfa63b9708fde523e3da6209",
  "sales:trucks:M09-630-S:05667495a61a2da5344e063d5ab6cf87cecdf564c79f75928b77a92acacec240",
  "sales:trucks:M09-630-S:92b3599c0ff56ddd58101cf7bc3d330a234bc2f5d3dca0ea0957906a0d4366ce",
  "sales:trucks:M09-715-S:14b130d73fbe86770fbbb294cc6be6cb40caefaa65883070514544f216fe6610",
  "sales:trucks:M09-715-S:02d6ccf269f76d06fe5c5cb34d542c108e85c31138372bd0692efd3bc88b6bdc",
  "sales:trucks:M09-715-S:d4ff0f413d36009589cc0c24612f506a48ddcbc0bb434615550f93dd5b0aaf78",
  "sales:trucks:M09-769-S:ab8caa4db42736bc13091a7395ca2d7ac73e1950dd6e2334ccb235cdb6579202",
  "sales:trucks:M09-769-S:8da1e54f96b75333f6a24b1cf8fa5efc7525753b71d04de39d940fcb9f36a4ff",
  "sales:trucks:M09-769-S:0ff35291b5e67df743c55c63ed19d4615a6e8ad8b29785aa7ae5551f52ab98b1",
  "sales:vans:M09-623-S:760d67c5c75bbfd0becba3e360e9dfc673da1d37842f71cf254e26d5ab63e0ef",
  "sales:vans:M09-623-S:fce1f6a8b055420a0c3d27b340ca9eff1924369645a354471407efb281f63233",
  "sales:vans:M09-623-S:1b2ead27c48da0b0920c31ec7b1898b62b7638cb5f42047b3bd673b9a18b53ef",
  "sales:vans:M09-641-S:a611dda7219385bcacfdf2cf423ebbed450991589c7d2b450cec39f75f58774a",
  "sales:vans:M09-641-S:4ccbe7df1aea21b6eb6c37c113df5b21954b1fbd57c69c8bed3af2ce22c3a5d8",
  "sales:vans:M09-641-S:1c052537eae02c7f34f90d1df5a2a03b3926ba944db1f96a99c4966a73912a5d"
]
);
const reviewedCategoryKeys: Readonly<Record<string,string>> = {
  "rentals:forklifts": "rentals:forklifts:M09-393-R:b0ea05c8b8c238b6063e5a0270e44d903da2a4b41e07ce2b5a2de083820bceac",
  "sales:cars-and-suvs": "sales:cars-and-suvs:M09-427-S:76243993b3331c1b8d09a56c96f73cb949a0e8bf4347c0e792d42dd13c9412ab",
  "sales:compressors": "sales:compressors:M09-786-S:4ae8a5673800d4b0ffaeb8fd1b9b822761d76d89f13b34525645826cdb139cd2",
  "sales:containers": "sales:containers:M09-765-S:040fb087677d2c099e0eafb2e8b0181ff36e1b883f62b53b4f3b9ab6b2abee15",
  "sales:forklifts-and-other": "sales:forklifts-and-other:M09-708-S:3ebe29c24ac99ebc815f8b6de1855f39271f898b2ae81771543feb3a38b6c54e",
  "sales:mobile-cranes": "sales:mobile-cranes:M09-593-S:8182c0a975b20ab61927519813e9fce91e066a7cc304fbfe56a60e3c513b0b42",
  "sales:scissor-lifts": "sales:scissor-lifts:M09-172-S:664fbc1b4ac5b4f16d347dd503bd022df6199ebe475fe632b4b7cc8c3eeef887",
  "sales:self-propelled-platforms": "sales:self-propelled-platforms:M09-167-S:c446b5c4436a78f2b378ba2d3436f77e51acfa10dd4c96a7bc4345fb1e73e60a",
  "sales:telehandlers": "sales:telehandlers:M09-415-S:fcc6608f4fa305bb701819b86b4c4a60f302ab3ba983d657f93b318ee92064d1",
  "sales:tracked-platforms": "sales:tracked-platforms:M09-231-S:dd52b1406505de2e8b16dd4ae3fb69a5a857a3cfeb08c3de9950381eb668ac12",
  "sales:tractor-units": "sales:tractor-units:M09-402-S:4e2bbe1e17e05c266f4a4b5271cabd85dda836fa4fe85075a8e754804fb1a66b",
  "sales:trailers": "sales:trailers:M09-607-S:dfaaafb780d0f9b7b1183ae18167b74ca27c7d5d370b2cb8d8ffbd435dde82a8",
  "sales:truck-mounted-platforms": "sales:truck-mounted-platforms:M09-649-S:e0cd05ad35e93aa0b3107c666481e2f5b0c4d48c4564b9a8d619b98231b48299",
  "sales:trucks": "sales:trucks:M09-548-S:ab3f83088c9a069e9db7fc173b0e49d6495d13c751279e6f0c871984ad9dbab6",
  "sales:vans": "sales:vans:M09-623-S:760d67c5c75bbfd0becba3e360e9dfc673da1d37842f71cf254e26d5ab63e0ef"
};
const excludedPlateDigests = new Set<string>(
[
  "57b49679f179a25aad6896097963cfe72ff4e89c8a04d85f87d241dc7dabc861",
  "ac339f6d5a2ec0f45709409201b69e16980262c2df02f4f4a2d3718269822961"
]
);
const visualKey=(o:LegacyOffer,p:LegacyPhoto)=>`${o.kind}:${o.category}:${o.code}:${p.thumbnail}`;
export function reviewedPhotos(o:LegacyOffer):LegacyPhoto[]{return o.images.filter(p=>reviewedPhotoKeys.has(visualKey(o,p))&&!excludedPlateDigests.has(p.thumbnail));}
export function otherLegacyPhotos(o:LegacyOffer):LegacyPhoto[]{return o.images.filter(p=>!reviewedPhotoKeys.has(visualKey(o,p))&&!excludedPlateDigests.has(p.thumbnail));}
// Preserve the inherited gallery order. Visual review is a cover preference for
// category artwork only, not a requirement for showing an individual offer.
// Known identification plates remain excluded; original bytes are never edited.
export function legacyGalleryPhotos(o:LegacyOffer):LegacyPhoto[]{return o.images.filter(p=>!excludedPlateDigests.has(p.thumbnail));}
export function offerCardMachine(o:LegacyOffer,locale:Locale="bg"):Machine{const machine=offerMachine(o,locale);return {...machine,images:legacyGalleryPhotos(o).map((p,i)=>photoImage(p,`${machine.title} · ${i+1}`))};}
export function categoryCover(snapshot:LegacySnapshot,kind:CatalogKind,category:string){
  const offers=selectOffers(snapshot,kind,category);const preferred=reviewedCategoryKeys[`${kind}:${category}`];
  for(const o of offers){const p=reviewedPhotos(o).find(p=>visualKey(o,p)===preferred);if(p)return {offer:o,photo:p};}
  for(const o of offers){const p=reviewedPhotos(o)[0];if(p)return {offer:o,photo:p};}
  return undefined;
}
export function heroCover(snapshot:LegacySnapshot,kind:CatalogKind){
  for(const category of kind==='sales'?['telehandlers','self-propelled-platforms','truck-mounted-platforms']:['forklifts']){const result=categoryCover(snapshot,kind,category);if(result)return result;}
  for(const o of selectOffers(snapshot,kind)){const p=reviewedPhotos(o)[0];if(p)return {offer:o,photo:p};}
  return undefined;
}
