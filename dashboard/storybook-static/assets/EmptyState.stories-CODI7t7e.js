import{j as e}from"./iframe-B4RuRoaR.js";import{B as h}from"./Button-PPVQRgMp.js";import{c as a}from"./createLucideIcon-BNYHY06u.js";import"./preload-helper-C1FmrZbK.js";import"./utils-C8nBGPD0.js";/**
 * @license lucide-react v0.344.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const w=a("AlertCircle",[["circle",{cx:"12",cy:"12",r:"10",key:"1mglay"}],["line",{x1:"12",x2:"12",y1:"8",y2:"12",key:"1pkeuh"}],["line",{x1:"12",x2:"12.01",y1:"16",y2:"16",key:"4dfq90"}]]);/**
 * @license lucide-react v0.344.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const v=a("Inbox",[["polyline",{points:"22 12 16 12 14 15 10 15 8 12 2 12",key:"o97t9d"}],["path",{d:"M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z",key:"oot6mr"}]]);/**
 * @license lucide-react v0.344.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const N=a("Search",[["circle",{cx:"11",cy:"11",r:"8",key:"4ej97u"}],["path",{d:"m21 21-4.3-4.3",key:"1qie3q"}]]);function f({icon:o,title:g,description:j,action:i}){return e.jsxs("div",{className:"flex flex-col items-center justify-center py-16 px-4",children:[e.jsx("div",{className:"w-12 h-12 rounded-xl bg-slate-100 flex items-center justify-center mb-4",children:e.jsx(o,{className:"w-6 h-6 text-slate-400"})}),e.jsx("h3",{className:"text-sm font-semibold text-slate-900 mb-1",children:g}),e.jsx("p",{className:"text-sm text-slate-500 text-center max-w-sm",children:j}),i&&e.jsx("div",{className:"mt-4",children:i})]})}f.__docgenInfo={description:"",methods:[],displayName:"EmptyState",props:{icon:{required:!0,tsType:{name:"LucideIcon"},description:""},title:{required:!0,tsType:{name:"string"},description:""},description:{required:!0,tsType:{name:"string"},description:""},action:{required:!1,tsType:{name:"ReactReactNode",raw:"React.ReactNode"},description:""}}};const I={title:"Design System/EmptyState",component:f,tags:["autodocs"],parameters:{layout:"centered",docs:{description:{component:"Placeholder shown when a list or table has no data. Includes icon, title, description, and optional action button."}}},decorators:[o=>e.jsx("div",{className:"w-[480px]",children:e.jsx(o,{})})]},t={args:{icon:v,title:"No events yet",description:"Events will appear here once your agents start making requests."}},r={args:{icon:N,title:"No results found",description:"Try adjusting your search or filter criteria to find what you're looking for.",action:e.jsx(h,{variant:"secondary",size:"default",children:"Clear Filters"})}},s={args:{icon:w,title:"Something went wrong",description:"We couldn't load your data. Please try again or contact support if the issue persists.",action:e.jsx(h,{variant:"primary",size:"default",children:"Retry"})}};var n,c,l;t.parameters={...t.parameters,docs:{...(n=t.parameters)==null?void 0:n.docs,source:{originalSource:`{
  args: {
    icon: Inbox,
    title: "No events yet",
    description: "Events will appear here once your agents start making requests."
  }
}`,...(l=(c=t.parameters)==null?void 0:c.docs)==null?void 0:l.source}}};var d,p,u;r.parameters={...r.parameters,docs:{...(d=r.parameters)==null?void 0:d.docs,source:{originalSource:`{
  args: {
    icon: Search,
    title: "No results found",
    description: "Try adjusting your search or filter criteria to find what you're looking for.",
    action: <Button variant="secondary" size="default">Clear Filters</Button>
  }
}`,...(u=(p=r.parameters)==null?void 0:p.docs)==null?void 0:u.source}}};var m,y,x;s.parameters={...s.parameters,docs:{...(m=s.parameters)==null?void 0:m.docs,source:{originalSource:`{
  args: {
    icon: AlertCircle,
    title: "Something went wrong",
    description: "We couldn't load your data. Please try again or contact support if the issue persists.",
    action: <Button variant="primary" size="default">Retry</Button>
  }
}`,...(x=(y=s.parameters)==null?void 0:y.docs)==null?void 0:x.source}}};const R=["Default","WithAction","Error"];export{t as Default,s as Error,r as WithAction,R as __namedExportsOrder,I as default};
