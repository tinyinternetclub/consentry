import{j as e}from"./iframe-B4RuRoaR.js";import"./preload-helper-C1FmrZbK.js";const $={pending:"bg-amber-400",allow_once:"bg-emerald-400",allow_session:"bg-teal-400",deny:"bg-red-400",denied:"bg-red-400",active:"bg-emerald-400",completed:"bg-slate-400",errored:"bg-red-400"};function l({status:s,pulse:A=!1,className:C=""}){const d=$[s]||"bg-slate-300";return e.jsxs("span",{className:`relative inline-flex h-2 w-2 ${C}`,children:[A&&e.jsx("span",{className:`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${d}`}),e.jsx("span",{className:`relative inline-flex rounded-full h-2 w-2 ${d}`})]})}l.__docgenInfo={description:"",methods:[],displayName:"StatusDot",props:{status:{required:!0,tsType:{name:"string"},description:""},pulse:{required:!1,tsType:{name:"boolean"},description:"",defaultValue:{value:"false",computed:!1}},className:{required:!1,tsType:{name:"string"},description:"",defaultValue:{value:"''",computed:!1}}}};const V={title:"Design System/StatusDot",component:l,tags:["autodocs"],parameters:{layout:"centered",docs:{description:{component:"A small colored circle indicating status (active, pending, denied, etc.) with optional pulse animation."}}},argTypes:{status:{control:"select",options:["active","pending","completed","errored","denied","allow_once","allow_session"]},pulse:{control:"boolean"}}},a={args:{status:"active"}},t={args:{status:"pending"}},r={args:{status:"completed"}},n={args:{status:"errored"}},o={args:{status:"denied"}},c={args:{status:"pending",pulse:!0}},i={render:s=>e.jsxs("div",{className:"flex items-center gap-2",children:[e.jsx(l,{...s}),e.jsx("span",{className:"text-sm text-neutral-600 capitalize",children:s.status})]}),args:{status:"active"}};var p,u,m;a.parameters={...a.parameters,docs:{...(p=a.parameters)==null?void 0:p.docs,source:{originalSource:`{
  args: {
    status: "active"
  }
}`,...(m=(u=a.parameters)==null?void 0:u.docs)==null?void 0:m.source}}};var g,f,x;t.parameters={...t.parameters,docs:{...(g=t.parameters)==null?void 0:g.docs,source:{originalSource:`{
  args: {
    status: "pending"
  }
}`,...(x=(f=t.parameters)==null?void 0:f.docs)==null?void 0:x.source}}};var v,b,h;r.parameters={...r.parameters,docs:{...(v=r.parameters)==null?void 0:v.docs,source:{originalSource:`{
  args: {
    status: "completed"
  }
}`,...(h=(b=r.parameters)==null?void 0:b.docs)==null?void 0:h.source}}};var S,y,N;n.parameters={...n.parameters,docs:{...(S=n.parameters)==null?void 0:S.docs,source:{originalSource:`{
  args: {
    status: "errored"
  }
}`,...(N=(y=n.parameters)==null?void 0:y.docs)==null?void 0:N.source}}};var j,w,_;o.parameters={...o.parameters,docs:{...(j=o.parameters)==null?void 0:j.docs,source:{originalSource:`{
  args: {
    status: "denied"
  }
}`,...(_=(w=o.parameters)==null?void 0:w.docs)==null?void 0:_.source}}};var D,E,P;c.parameters={...c.parameters,docs:{...(D=c.parameters)==null?void 0:D.docs,source:{originalSource:`{
  args: {
    status: "pending",
    pulse: true
  }
}`,...(P=(E=c.parameters)==null?void 0:E.docs)==null?void 0:P.source}}};var T,W,q;i.parameters={...i.parameters,docs:{...(T=i.parameters)==null?void 0:T.docs,source:{originalSource:`{
  render: args => <div className="flex items-center gap-2">
      <StatusDot {...args} />
      <span className="text-sm text-neutral-600 capitalize">{args.status}</span>
    </div>,
  args: {
    status: "active"
  }
}`,...(q=(W=i.parameters)==null?void 0:W.docs)==null?void 0:q.source}}};const I=["Active","Pending","Completed","Errored","Denied","WithPulse","WithLabel"];export{a as Active,r as Completed,o as Denied,n as Errored,t as Pending,i as WithLabel,c as WithPulse,I as __namedExportsOrder,V as default};
