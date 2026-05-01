import{j as e}from"./iframe-B4RuRoaR.js";import{S as v}from"./shield-CSP5VvJx.js";import{c as g}from"./createLucideIcon-BNYHY06u.js";import{A}from"./activity-B56d6N9x.js";import"./preload-helper-C1FmrZbK.js";/**
 * @license lucide-react v0.344.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const j=g("AlertTriangle",[["path",{d:"m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z",key:"c3ski4"}],["path",{d:"M12 9v4",key:"juzpu7"}],["path",{d:"M12 17h.01",key:"p32p05"}]]);/**
 * @license lucide-react v0.344.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const S=g("CheckCircle",[["path",{d:"M22 11.08V12a10 10 0 1 1-5.93-9.14",key:"g774vq"}],["path",{d:"m9 11 3 3L22 4",key:"1pflzl"}]]);function N({icon:o,label:C,count:y,countClassName:f}){return e.jsxs("div",{className:"border border-neutral-200 dark:border-neutral-800 rounded-lg p-4",children:[e.jsxs("div",{className:"flex items-center gap-2 mb-3",children:[o,e.jsx("span",{className:"text-sm font-medium text-neutral-900 dark:text-neutral-100",children:C})]}),e.jsx("div",{className:`text-3xl font-light ${f??"text-neutral-900 dark:text-neutral-100"}`,children:y})]})}N.__docgenInfo={description:"",methods:[],displayName:"StatCard",props:{icon:{required:!0,tsType:{name:"ReactNode"},description:""},label:{required:!0,tsType:{name:"string"},description:""},count:{required:!0,tsType:{name:"number"},description:""},countClassName:{required:!1,tsType:{name:"string"},description:""}}};const E={title:"Design System/StatCard",component:N,tags:["autodocs"],parameters:{layout:"centered",docs:{description:{component:"A compact metric card showing an icon, label, and numeric count. Used in dashboard summary rows."}}},decorators:[o=>e.jsx("div",{className:"w-64",children:e.jsx(o,{})})]},t={args:{icon:e.jsx(v,{className:"w-5 h-5 text-emerald-600",strokeWidth:1.5}),label:"Policies Active",count:12}},a={args:{icon:e.jsx(j,{className:"w-5 h-5 text-amber-600",strokeWidth:1.5}),label:"High Risk Events",count:3,countClassName:"text-amber-600 dark:text-amber-400"}},r={args:{icon:e.jsx(S,{className:"w-5 h-5 text-emerald-600",strokeWidth:1.5}),label:"Approved Requests",count:1024,countClassName:"text-emerald-600 dark:text-emerald-400"}},s={args:{icon:e.jsx(A,{className:"w-5 h-5 text-blue-600",strokeWidth:1.5}),label:"Requests Today",count:47,countClassName:"text-blue-600 dark:text-blue-400"}};var n,c,i;t.parameters={...t.parameters,docs:{...(n=t.parameters)==null?void 0:n.docs,source:{originalSource:`{
  args: {
    icon: <Shield className="w-5 h-5 text-emerald-600" strokeWidth={1.5} />,
    label: "Policies Active",
    count: 12
  }
}`,...(i=(c=t.parameters)==null?void 0:c.docs)==null?void 0:i.source}}};var l,d,m;a.parameters={...a.parameters,docs:{...(l=a.parameters)==null?void 0:l.docs,source:{originalSource:`{
  args: {
    icon: <AlertTriangle className="w-5 h-5 text-amber-600" strokeWidth={1.5} />,
    label: "High Risk Events",
    count: 3,
    countClassName: "text-amber-600 dark:text-amber-400"
  }
}`,...(m=(d=a.parameters)==null?void 0:d.docs)==null?void 0:m.source}}};var u,p,h;r.parameters={...r.parameters,docs:{...(u=r.parameters)==null?void 0:u.docs,source:{originalSource:`{
  args: {
    icon: <CheckCircle className="w-5 h-5 text-emerald-600" strokeWidth={1.5} />,
    label: "Approved Requests",
    count: 1024,
    countClassName: "text-emerald-600 dark:text-emerald-400"
  }
}`,...(h=(p=r.parameters)==null?void 0:p.docs)==null?void 0:h.source}}};var x,b,k;s.parameters={...s.parameters,docs:{...(x=s.parameters)==null?void 0:x.docs,source:{originalSource:`{
  args: {
    icon: <Activity className="w-5 h-5 text-blue-600" strokeWidth={1.5} />,
    label: "Requests Today",
    count: 47,
    countClassName: "text-blue-600 dark:text-blue-400"
  }
}`,...(k=(b=s.parameters)==null?void 0:b.docs)==null?void 0:k.source}}};const _=["Default","WithCustomColor","Safe","WithActivity"];export{t as Default,r as Safe,s as WithActivity,a as WithCustomColor,_ as __namedExportsOrder,E as default};
