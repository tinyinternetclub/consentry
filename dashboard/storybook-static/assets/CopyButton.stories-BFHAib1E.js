import{r as y,j as e}from"./iframe-B4RuRoaR.js";import{c as g}from"./utils-C8nBGPD0.js";import{c as m}from"./createLucideIcon-BNYHY06u.js";import"./preload-helper-C1FmrZbK.js";/**
 * @license lucide-react v0.344.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const f=m("Check",[["path",{d:"M20 6 9 17l-5-5",key:"1gmf2c"}]]);/**
 * @license lucide-react v0.344.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const b=m("Copy",[["rect",{width:"14",height:"14",x:"8",y:"8",rx:"2",ry:"2",key:"17jyea"}],["path",{d:"M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2",key:"zix9uf"}]]);function u({text:t,className:x}){const[s,a]=y.useState(!1),h=()=>{navigator.clipboard.writeText(t),a(!0),setTimeout(()=>a(!1),2e3)};return e.jsxs("button",{onClick:h,className:g("flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-neutral-400 hover:text-neutral-200 hover:bg-neutral-700 transition-colors",x),title:"Copy to clipboard",children:[s?e.jsx(f,{className:"w-3.5 h-3.5 text-[#D7CFC7]",strokeWidth:1}):e.jsx(b,{className:"w-3.5 h-3.5",strokeWidth:1}),e.jsx("span",{className:"text-[11px] font-mono",children:s?"Copied":"Copy"})]})}u.__docgenInfo={description:"",methods:[],displayName:"CopyButton",props:{text:{required:!0,tsType:{name:"string"},description:""},className:{required:!1,tsType:{name:"string"},description:""}}};const v={title:"Design System/CopyButton",component:u,tags:["autodocs"],parameters:{layout:"centered",docs:{description:{component:"A button that copies text to the clipboard and shows a brief confirmation."}}}},r={args:{text:"Hello, world!"},decorators:[t=>e.jsx("div",{className:"bg-neutral-900 p-4 rounded-md",children:e.jsx(t,{})})]},o={args:{text:"Hello, world!"},decorators:[t=>e.jsx("div",{className:"bg-white p-4 rounded-md border border-neutral-200",children:e.jsx(t,{})})]};var n,d,c;r.parameters={...r.parameters,docs:{...(n=r.parameters)==null?void 0:n.docs,source:{originalSource:`{
  args: {
    text: "Hello, world!"
  },
  decorators: [Story => <div className="bg-neutral-900 p-4 rounded-md">
        <Story />
      </div>]
}`,...(c=(d=r.parameters)==null?void 0:d.docs)==null?void 0:c.source}}};var i,p,l;o.parameters={...o.parameters,docs:{...(i=o.parameters)==null?void 0:i.docs,source:{originalSource:`{
  args: {
    text: "Hello, world!"
  },
  decorators: [Story => <div className="bg-white p-4 rounded-md border border-neutral-200">
        <Story />
      </div>]
}`,...(l=(p=o.parameters)==null?void 0:p.docs)==null?void 0:l.source}}};const k=["Default","OnLight"];export{r as Default,o as OnLight,k as __namedExportsOrder,v as default};
