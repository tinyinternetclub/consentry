import{j as e}from"./iframe-B4RuRoaR.js";import"./preload-helper-C1FmrZbK.js";const K={low:"bg-emerald-50 text-emerald-700 ring-emerald-600/20",medium:"bg-amber-50 text-amber-700 ring-amber-600/20",high:"bg-orange-50 text-orange-700 ring-orange-600/20",critical:"bg-red-50 text-red-700 ring-red-600/20"},Q={pending:"bg-amber-50 text-amber-700 ring-amber-600/20",allow_once:"bg-emerald-50 text-emerald-700 ring-emerald-600/20",allow_session:"bg-teal-50 text-teal-700 ring-teal-600/20",deny:"bg-red-50 text-red-700 ring-red-600/20",denied:"bg-red-50 text-red-700 ring-red-600/20",active:"bg-emerald-50 text-emerald-700 ring-emerald-600/20",completed:"bg-slate-50 text-slate-600 ring-slate-500/20",errored:"bg-red-50 text-red-700 ring-red-600/20",trusted:"bg-emerald-50 text-emerald-700 ring-emerald-600/20",limited:"bg-amber-50 text-amber-700 ring-amber-600/20",untrusted:"bg-red-50 text-red-700 ring-red-600/20"};function a({children:G,variant:g="neutral",level:p,status:v,className:J=""}){let r="bg-slate-50 text-slate-600 ring-slate-500/20";return g==="risk"&&p?r=K[p]||r:g==="status"&&v&&(r=Q[v]||r),e.jsx("span",{className:`inline-flex items-center rounded-md px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${r} ${J}`,children:G})}a.__docgenInfo={description:"",methods:[],displayName:"Badge",props:{children:{required:!0,tsType:{name:"ReactReactNode",raw:"React.ReactNode"},description:""},variant:{required:!1,tsType:{name:"union",raw:"'risk' | 'status' | 'neutral'",elements:[{name:"literal",value:"'risk'"},{name:"literal",value:"'status'"},{name:"literal",value:"'neutral'"}]},description:"",defaultValue:{value:"'neutral'",computed:!1}},level:{required:!1,tsType:{name:"union",raw:"'low' | 'medium' | 'high' | 'critical'",elements:[{name:"literal",value:"'low'"},{name:"literal",value:"'medium'"},{name:"literal",value:"'high'"},{name:"literal",value:"'critical'"}]},description:""},status:{required:!1,tsType:{name:"string"},description:""},className:{required:!1,tsType:{name:"string"},description:"",defaultValue:{value:"''",computed:!1}}}};const Y={title:"Design System/Badge",component:a,tags:["autodocs"],parameters:{layout:"centered",docs:{description:{component:"A small label for risk levels, statuses, or neutral tags. Variant determines the color scheme — risk badges map to severity colors, status badges to state colors."}}},argTypes:{variant:{control:"select",options:["risk","status","neutral"]},level:{control:"select",options:["low","medium","high","critical"],if:{arg:"variant",eq:"risk"}},status:{control:"select",options:["active","pending","completed","errored","denied","trusted","untrusted"],if:{arg:"variant",eq:"status"}}}},t={args:{variant:"neutral",children:"Neutral"}},s={args:{variant:"risk",level:"low",children:"Low"}},i={args:{variant:"risk",level:"medium",children:"Medium"}},n={args:{variant:"risk",level:"high",children:"High"}},d={args:{variant:"risk",level:"critical",children:"Critical"}},l={args:{variant:"status",status:"active",children:"Active"}},c={args:{variant:"status",status:"pending",children:"Pending"}},o={args:{variant:"status",status:"completed",children:"Completed"}},u={args:{variant:"status",status:"errored",children:"Errored"}},m={render:()=>e.jsxs("div",{className:"space-y-4",children:[e.jsxs("div",{children:[e.jsx("p",{className:"text-xs font-medium text-slate-500 uppercase tracking-wider mb-2",children:"Risk"}),e.jsxs("div",{className:"flex flex-wrap gap-2",children:[e.jsx(a,{variant:"risk",level:"low",children:"Low"}),e.jsx(a,{variant:"risk",level:"medium",children:"Medium"}),e.jsx(a,{variant:"risk",level:"high",children:"High"}),e.jsx(a,{variant:"risk",level:"critical",children:"Critical"})]})]}),e.jsxs("div",{children:[e.jsx("p",{className:"text-xs font-medium text-slate-500 uppercase tracking-wider mb-2",children:"Status"}),e.jsxs("div",{className:"flex flex-wrap gap-2",children:[e.jsx(a,{variant:"status",status:"active",children:"Active"}),e.jsx(a,{variant:"status",status:"pending",children:"Pending"}),e.jsx(a,{variant:"status",status:"completed",children:"Completed"}),e.jsx(a,{variant:"status",status:"errored",children:"Errored"}),e.jsx(a,{variant:"status",status:"denied",children:"Denied"}),e.jsx(a,{variant:"status",status:"trusted",children:"Trusted"}),e.jsx(a,{variant:"status",status:"untrusted",children:"Untrusted"})]})]}),e.jsxs("div",{children:[e.jsx("p",{className:"text-xs font-medium text-slate-500 uppercase tracking-wider mb-2",children:"Neutral"}),e.jsx("div",{className:"flex flex-wrap gap-2",children:e.jsx(a,{variant:"neutral",children:"Default"})})]})]})};var x,h,k;t.parameters={...t.parameters,docs:{...(x=t.parameters)==null?void 0:x.docs,source:{originalSource:`{
  args: {
    variant: "neutral",
    children: "Neutral"
  }
}`,...(k=(h=t.parameters)==null?void 0:h.docs)==null?void 0:k.source}}};var f,b,w;s.parameters={...s.parameters,docs:{...(f=s.parameters)==null?void 0:f.docs,source:{originalSource:`{
  args: {
    variant: "risk",
    level: "low",
    children: "Low"
  }
}`,...(w=(b=s.parameters)==null?void 0:b.docs)==null?void 0:w.source}}};var B,j,N;i.parameters={...i.parameters,docs:{...(B=i.parameters)==null?void 0:B.docs,source:{originalSource:`{
  args: {
    variant: "risk",
    level: "medium",
    children: "Medium"
  }
}`,...(N=(j=i.parameters)==null?void 0:j.docs)==null?void 0:N.source}}};var S,C,R;n.parameters={...n.parameters,docs:{...(S=n.parameters)==null?void 0:S.docs,source:{originalSource:`{
  args: {
    variant: "risk",
    level: "high",
    children: "High"
  }
}`,...(R=(C=n.parameters)==null?void 0:C.docs)==null?void 0:R.source}}};var y,A,E;d.parameters={...d.parameters,docs:{...(y=d.parameters)==null?void 0:y.docs,source:{originalSource:`{
  args: {
    variant: "risk",
    level: "critical",
    children: "Critical"
  }
}`,...(E=(A=d.parameters)==null?void 0:A.docs)==null?void 0:E.source}}};var T,q,H;l.parameters={...l.parameters,docs:{...(T=l.parameters)==null?void 0:T.docs,source:{originalSource:`{
  args: {
    variant: "status",
    status: "active",
    children: "Active"
  }
}`,...(H=(q=l.parameters)==null?void 0:q.docs)==null?void 0:H.source}}};var L,M,P;c.parameters={...c.parameters,docs:{...(L=c.parameters)==null?void 0:L.docs,source:{originalSource:`{
  args: {
    variant: "status",
    status: "pending",
    children: "Pending"
  }
}`,...(P=(M=c.parameters)==null?void 0:M.docs)==null?void 0:P.source}}};var _,D,V;o.parameters={...o.parameters,docs:{...(_=o.parameters)==null?void 0:_.docs,source:{originalSource:`{
  args: {
    variant: "status",
    status: "completed",
    children: "Completed"
  }
}`,...(V=(D=o.parameters)==null?void 0:D.docs)==null?void 0:V.source}}};var U,$,I;u.parameters={...u.parameters,docs:{...(U=u.parameters)==null?void 0:U.docs,source:{originalSource:`{
  args: {
    variant: "status",
    status: "errored",
    children: "Errored"
  }
}`,...(I=($=u.parameters)==null?void 0:$.docs)==null?void 0:I.source}}};var O,z,F;m.parameters={...m.parameters,docs:{...(O=m.parameters)==null?void 0:O.docs,source:{originalSource:`{
  render: () => <div className="space-y-4">
      <div>
        <p className="text-xs font-medium text-slate-500 uppercase tracking-wider mb-2">Risk</p>
        <div className="flex flex-wrap gap-2">
          <Badge variant="risk" level="low">Low</Badge>
          <Badge variant="risk" level="medium">Medium</Badge>
          <Badge variant="risk" level="high">High</Badge>
          <Badge variant="risk" level="critical">Critical</Badge>
        </div>
      </div>
      <div>
        <p className="text-xs font-medium text-slate-500 uppercase tracking-wider mb-2">Status</p>
        <div className="flex flex-wrap gap-2">
          <Badge variant="status" status="active">Active</Badge>
          <Badge variant="status" status="pending">Pending</Badge>
          <Badge variant="status" status="completed">Completed</Badge>
          <Badge variant="status" status="errored">Errored</Badge>
          <Badge variant="status" status="denied">Denied</Badge>
          <Badge variant="status" status="trusted">Trusted</Badge>
          <Badge variant="status" status="untrusted">Untrusted</Badge>
        </div>
      </div>
      <div>
        <p className="text-xs font-medium text-slate-500 uppercase tracking-wider mb-2">Neutral</p>
        <div className="flex flex-wrap gap-2">
          <Badge variant="neutral">Default</Badge>
        </div>
      </div>
    </div>
}`,...(F=(z=m.parameters)==null?void 0:z.docs)==null?void 0:F.source}}};const Z=["Neutral","RiskLow","RiskMedium","RiskHigh","RiskCritical","StatusActive","StatusPending","StatusCompleted","StatusErrored","AllVariants"];export{m as AllVariants,t as Neutral,d as RiskCritical,n as RiskHigh,s as RiskLow,i as RiskMedium,l as StatusActive,o as StatusCompleted,u as StatusErrored,c as StatusPending,Z as __namedExportsOrder,Y as default};
