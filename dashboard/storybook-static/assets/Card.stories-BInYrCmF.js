import{j as e}from"./iframe-B4RuRoaR.js";import"./preload-helper-C1FmrZbK.js";function T({children:t,className:a="",padding:r=!0,hover:R=!1,onClick:k}){return e.jsx("div",{onClick:k,className:`bg-white rounded-lg border border-neutral-200 ${r?"p-5":""} ${R?"hover:border-neutral-300 transition-all duration-200 cursor-pointer":""} ${a}`,children:t})}function c({title:t,subtitle:a,action:r}){return e.jsxs("div",{className:"flex items-start justify-between mb-4",children:[e.jsxs("div",{children:[e.jsx("h3",{className:"text-card-title text-neutral-950",children:t}),a&&e.jsx("p",{className:"text-caption text-neutral-500 mt-0.5",children:a})]}),r&&e.jsx("div",{children:r})]})}T.__docgenInfo={description:"",methods:[],displayName:"Card",props:{children:{required:!0,tsType:{name:"ReactReactNode",raw:"React.ReactNode"},description:""},className:{required:!1,tsType:{name:"string"},description:"",defaultValue:{value:"''",computed:!1}},padding:{required:!1,tsType:{name:"boolean"},description:"",defaultValue:{value:"true",computed:!1}},hover:{required:!1,tsType:{name:"boolean"},description:"",defaultValue:{value:"false",computed:!1}},onClick:{required:!1,tsType:{name:"signature",type:"function",raw:"() => void",signature:{arguments:[],return:{name:"void"}}},description:""}}};c.__docgenInfo={description:"",methods:[],displayName:"CardHeader",props:{title:{required:!0,tsType:{name:"string"},description:""},subtitle:{required:!1,tsType:{name:"string"},description:""},action:{required:!1,tsType:{name:"ReactReactNode",raw:"React.ReactNode"},description:""}}};const w={title:"Design System/Card",component:T,tags:["autodocs"],parameters:{layout:"centered",docs:{description:{component:"A container with optional header, hover state, and click handler. Used as the base surface for dashboard content sections."}}},argTypes:{padding:{control:"boolean"},hover:{control:"boolean"},onClick:{action:"clicked"}},decorators:[t=>e.jsx("div",{className:"w-96",children:e.jsx(t,{})})]},s={args:{children:e.jsx("div",{children:e.jsx("p",{className:"text-sm text-neutral-700",children:"Card content goes here."})})}},n={args:{children:e.jsxs(e.Fragment,{children:[e.jsx(c,{title:"Card Title",subtitle:"Optional subtitle"}),e.jsx("p",{className:"text-sm text-neutral-700",children:"Card body content."})]})}},d={args:{children:e.jsxs(e.Fragment,{children:[e.jsx(c,{title:"Settings",subtitle:"Manage your preferences",action:e.jsx("button",{className:"text-xs text-teal-600 hover:text-teal-700 font-medium",children:"Edit"})}),e.jsx("p",{className:"text-sm text-neutral-700",children:"Card body content."})]})}},o={args:{hover:!0,onClick:void 0,children:e.jsxs("div",{children:[e.jsx("p",{className:"text-sm font-medium text-neutral-900",children:"Clickable Card"}),e.jsx("p",{className:"text-xs text-neutral-500 mt-1",children:"Hover me to see the effect."})]})}},i={args:{padding:!1,children:e.jsx("div",{className:"p-5",children:e.jsx("p",{className:"text-sm text-neutral-700",children:"Custom padding via children."})})}};var l,m,u;s.parameters={...s.parameters,docs:{...(l=s.parameters)==null?void 0:l.docs,source:{originalSource:`{
  args: {
    children: <div>
        <p className="text-sm text-neutral-700">Card content goes here.</p>
      </div>
  }
}`,...(u=(m=s.parameters)==null?void 0:m.docs)==null?void 0:u.source}}};var p,x,h;n.parameters={...n.parameters,docs:{...(p=n.parameters)==null?void 0:p.docs,source:{originalSource:`{
  args: {
    children: <>
        <CardHeader title="Card Title" subtitle="Optional subtitle" />
        <p className="text-sm text-neutral-700">Card body content.</p>
      </>
  }
}`,...(h=(x=n.parameters)==null?void 0:x.docs)==null?void 0:h.source}}};var g,f,v;d.parameters={...d.parameters,docs:{...(g=d.parameters)==null?void 0:g.docs,source:{originalSource:`{
  args: {
    children: <>
        <CardHeader title="Settings" subtitle="Manage your preferences" action={<button className="text-xs text-teal-600 hover:text-teal-700 font-medium">
              Edit
            </button>} />
        <p className="text-sm text-neutral-700">Card body content.</p>
      </>
  }
}`,...(v=(f=d.parameters)==null?void 0:f.docs)==null?void 0:v.source}}};var N,b,j;o.parameters={...o.parameters,docs:{...(N=o.parameters)==null?void 0:N.docs,source:{originalSource:`{
  args: {
    hover: true,
    onClick: undefined,
    children: <div>
        <p className="text-sm font-medium text-neutral-900">Clickable Card</p>
        <p className="text-xs text-neutral-500 mt-1">Hover me to see the effect.</p>
      </div>
  }
}`,...(j=(b=o.parameters)==null?void 0:b.docs)==null?void 0:j.source}}};var C,y,H;i.parameters={...i.parameters,docs:{...(C=i.parameters)==null?void 0:C.docs,source:{originalSource:`{
  args: {
    padding: false,
    children: <div className="p-5">
        <p className="text-sm text-neutral-700">Custom padding via children.</p>
      </div>
  }
}`,...(H=(y=i.parameters)==null?void 0:y.docs)==null?void 0:H.source}}};const _=["Default","WithHeader","WithHeaderAndAction","Hoverable","NoPadding"];export{s as Default,o as Hoverable,i as NoPadding,n as WithHeader,d as WithHeaderAndAction,_ as __namedExportsOrder,w as default};
