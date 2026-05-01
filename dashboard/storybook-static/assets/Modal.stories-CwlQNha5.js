import{r as o,j as e}from"./iframe-B4RuRoaR.js";import{X as S}from"./x-BEVawFzN.js";import{B as d}from"./Button-PPVQRgMp.js";import"./preload-helper-C1FmrZbK.js";import"./createLucideIcon-BNYHY06u.js";import"./utils-C8nBGPD0.js";const T={sm:"max-w-md",md:"max-w-lg",lg:"max-w-2xl"};function c({open:t,onClose:s,title:a,children:k,size:C="md"}){const m=o.useRef(null);return o.useEffect(()=>(t?document.body.style.overflow="hidden":document.body.style.overflow="",()=>{document.body.style.overflow=""}),[t]),t?e.jsxs("div",{ref:m,className:"fixed inset-0 z-50 flex items-center justify-center p-4",onClick:z=>{z.target===m.current&&s()},children:[e.jsx("div",{className:"fixed inset-0 bg-slate-900/50 backdrop-blur-sm"}),e.jsxs("div",{className:`relative bg-white rounded-xl shadow-2xl ${T[C]} w-full max-h-[85vh] flex flex-col animate-in`,children:[e.jsxs("div",{className:"flex items-center justify-between px-5 py-4 border-b border-slate-100",children:[e.jsx("h2",{className:"text-base font-semibold text-slate-900",children:a}),e.jsx("button",{onClick:s,className:"p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors",children:e.jsx(S,{className:"w-4 h-4",strokeWidth:1.5})})]}),e.jsx("div",{className:"overflow-y-auto p-5 scrollbar-thin",children:k})]})]}):null}c.__docgenInfo={description:"",methods:[],displayName:"Modal",props:{open:{required:!0,tsType:{name:"boolean"},description:""},onClose:{required:!0,tsType:{name:"signature",type:"function",raw:"() => void",signature:{arguments:[],return:{name:"void"}}},description:""},title:{required:!0,tsType:{name:"string"},description:""},children:{required:!0,tsType:{name:"ReactReactNode",raw:"React.ReactNode"},description:""},size:{required:!1,tsType:{name:"union",raw:"'sm' | 'md' | 'lg'",elements:[{name:"literal",value:"'sm'"},{name:"literal",value:"'md'"},{name:"literal",value:"'lg'"}]},description:"",defaultValue:{value:"'md'",computed:!1}}}};const E={title:"Design System/Modal",component:c,tags:["autodocs"],parameters:{layout:"centered",docs:{description:{component:"An overlay dialog with backdrop, close button, and configurable size. Supports sm, md, and lg widths."}}},argTypes:{size:{control:"select",options:["sm","md","lg"]},onClose:{action:"closed"}}},n={args:{open:!0,onClose:()=>{},title:"Confirm Action",size:"sm",children:e.jsxs("div",{className:"space-y-4",children:[e.jsx("p",{className:"text-sm text-slate-600",children:"Are you sure you want to proceed with this action?"}),e.jsxs("div",{className:"flex justify-end gap-2",children:[e.jsx(d,{variant:"secondary",size:"default",children:"Cancel"}),e.jsx(d,{variant:"primary",size:"default",children:"Confirm"})]})]})}},r={args:{open:!0,onClose:()=>{},title:"Event Details",size:"md",children:e.jsxs("div",{className:"space-y-4",children:[e.jsxs("div",{children:[e.jsx("p",{className:"text-xs font-medium text-slate-500 uppercase tracking-wider",children:"Agent"}),e.jsx("p",{className:"text-sm text-slate-900 mt-1",children:"claude-desktop"})]}),e.jsxs("div",{children:[e.jsx("p",{className:"text-xs font-medium text-slate-500 uppercase tracking-wider",children:"Tool"}),e.jsx("p",{className:"text-sm text-slate-900 mt-1 font-mono",children:"read_file"})]}),e.jsxs("div",{children:[e.jsx("p",{className:"text-xs font-medium text-slate-500 uppercase tracking-wider",children:"Timestamp"}),e.jsx("p",{className:"text-sm text-slate-900 mt-1",children:"2025-04-28 14:32:10"})]})]})}},i={args:{open:!0,onClose:()=>{},title:"Policy Configuration",size:"lg",children:e.jsxs("div",{className:"space-y-6",children:[e.jsxs("div",{className:"grid grid-cols-2 gap-4",children:[e.jsxs("div",{className:"border border-slate-200 rounded-lg p-4",children:[e.jsx("p",{className:"text-sm font-medium text-slate-900",children:"Policy Name"}),e.jsx("p",{className:"text-xs text-slate-500 mt-1",children:"Default Restrictive"})]}),e.jsxs("div",{className:"border border-slate-200 rounded-lg p-4",children:[e.jsx("p",{className:"text-sm font-medium text-slate-900",children:"Severity"}),e.jsx("p",{className:"text-xs text-slate-500 mt-1",children:"High"})]})]}),e.jsx("p",{className:"text-sm text-slate-600",children:"This policy restricts all high-risk operations and requires explicit user consent for medium-risk actions."})]})}},l={render:function(){const[s,a]=o.useState(!1);return e.jsxs(e.Fragment,{children:[e.jsx(d,{variant:"primary",onClick:()=>a(!0),children:"Open Modal"}),e.jsx(c,{open:s,onClose:()=>a(!1),title:"Interactive Modal",children:e.jsx("p",{className:"text-sm text-slate-600",children:"This modal can be opened and closed interactively in Storybook."})})]})}};var p,u,x;n.parameters={...n.parameters,docs:{...(p=n.parameters)==null?void 0:p.docs,source:{originalSource:`{
  args: {
    open: true,
    onClose: () => {},
    title: "Confirm Action",
    size: "sm",
    children: <div className="space-y-4">
        <p className="text-sm text-slate-600">Are you sure you want to proceed with this action?</p>
        <div className="flex justify-end gap-2">
          <Button variant="secondary" size="default">Cancel</Button>
          <Button variant="primary" size="default">Confirm</Button>
        </div>
      </div>
  }
}`,...(x=(u=n.parameters)==null?void 0:u.docs)==null?void 0:x.source}}};var f,v,h;r.parameters={...r.parameters,docs:{...(f=r.parameters)==null?void 0:f.docs,source:{originalSource:`{
  args: {
    open: true,
    onClose: () => {},
    title: "Event Details",
    size: "md",
    children: <div className="space-y-4">
        <div>
          <p className="text-xs font-medium text-slate-500 uppercase tracking-wider">Agent</p>
          <p className="text-sm text-slate-900 mt-1">claude-desktop</p>
        </div>
        <div>
          <p className="text-xs font-medium text-slate-500 uppercase tracking-wider">Tool</p>
          <p className="text-sm text-slate-900 mt-1 font-mono">read_file</p>
        </div>
        <div>
          <p className="text-xs font-medium text-slate-500 uppercase tracking-wider">Timestamp</p>
          <p className="text-sm text-slate-900 mt-1">2025-04-28 14:32:10</p>
        </div>
      </div>
  }
}`,...(h=(v=r.parameters)==null?void 0:v.docs)==null?void 0:h.source}}};var g,N,y;i.parameters={...i.parameters,docs:{...(g=i.parameters)==null?void 0:g.docs,source:{originalSource:`{
  args: {
    open: true,
    onClose: () => {},
    title: "Policy Configuration",
    size: "lg",
    children: <div className="space-y-6">
        <div className="grid grid-cols-2 gap-4">
          <div className="border border-slate-200 rounded-lg p-4">
            <p className="text-sm font-medium text-slate-900">Policy Name</p>
            <p className="text-xs text-slate-500 mt-1">Default Restrictive</p>
          </div>
          <div className="border border-slate-200 rounded-lg p-4">
            <p className="text-sm font-medium text-slate-900">Severity</p>
            <p className="text-xs text-slate-500 mt-1">High</p>
          </div>
        </div>
        <p className="text-sm text-slate-600">This policy restricts all high-risk operations and requires explicit user consent for medium-risk actions.</p>
      </div>
  }
}`,...(y=(N=i.parameters)==null?void 0:N.docs)==null?void 0:y.source}}};var j,b,w;l.parameters={...l.parameters,docs:{...(j=l.parameters)==null?void 0:j.docs,source:{originalSource:`{
  render: function Render() {
    const [open, setOpen] = useState(false);
    return <>
        <Button variant="primary" onClick={() => setOpen(true)}>Open Modal</Button>
        <Modal open={open} onClose={() => setOpen(false)} title="Interactive Modal">
          <p className="text-sm text-slate-600">This modal can be opened and closed interactively in Storybook.</p>
        </Modal>
      </>;
  }
}`,...(w=(b=l.parameters)==null?void 0:b.docs)==null?void 0:w.source}}};const _=["Small","Medium","Large","Interactive"];export{l as Interactive,i as Large,r as Medium,n as Small,_ as __namedExportsOrder,E as default};
