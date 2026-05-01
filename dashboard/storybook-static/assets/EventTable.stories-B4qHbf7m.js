import{r as v,j as e}from"./iframe-B4RuRoaR.js";import{R as ae}from"./RiskBadge-BD_vlJRr.js";import{F as c}from"./FilterDropdown-DjUAkriE.js";import{c as re}from"./createLucideIcon-BNYHY06u.js";import{C as Q}from"./chevron-down-Bdk2qpvy.js";import"./preload-helper-C1FmrZbK.js";/**
 * @license lucide-react v0.344.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const N=re("BarChart3",[["path",{d:"M3 3v18h18",key:"1s2lah"}],["path",{d:"M18 17V9",key:"2bz60n"}],["path",{d:"M13 17V5",key:"1frdt8"}],["path",{d:"M8 17v-3",key:"17ska0"}]]);function d(){return e.jsx(Q,{className:"inline w-3 h-3 ml-0.5 opacity-50",strokeWidth:1.5})}const y=["Approve once","Approve always","Deny once","Deny always"],n="pb-2.5 pr-4 text-left text-[11px] font-medium text-neutral-600 dark:text-neutral-400 uppercase tracking-wider whitespace-nowrap";function X({rows:j,showResolution:s=!1,showFilterBar:b=!1,filterOptions:t={},showFooter:Y=!1,footerLeft:l,footerRight:R}){const[Z,ee]=v.useState({}),[se,te]=v.useState({});return e.jsxs("div",{children:[b&&e.jsxs("div",{className:"flex items-center justify-between gap-3 mb-4 flex-wrap",children:[l&&e.jsxs("div",{className:"flex items-center gap-2 text-xs text-neutral-600 dark:text-neutral-300",children:[e.jsx(N,{size:16,strokeWidth:1.5,className:"text-neutral-600 dark:text-neutral-400 flex-shrink-0"}),l]}),e.jsxs("div",{className:"flex items-center gap-2 flex-wrap ml-auto",children:[t.Risk&&e.jsx(c,{label:"Risk",options:t.Risk}),t.Agent&&e.jsx(c,{label:"Agent",options:t.Agent}),t.Categories&&e.jsx(c,{label:"Categories",options:t.Categories}),t.Tool&&e.jsx(c,{label:"Tool",options:t.Tool})]})]}),e.jsx("div",{className:"overflow-x-auto",children:e.jsxs("table",{className:"w-full border-collapse",children:[e.jsx("thead",{children:e.jsxs("tr",{className:"border-b border-neutral-200 dark:border-neutral-800",children:[e.jsxs("th",{className:`${n} min-w-[120px]`,children:["TIMESTAMP ",e.jsx(d,{})]}),!s&&e.jsxs("th",{className:n,children:["AGENT ",e.jsx(d,{})]}),e.jsxs("th",{className:n,children:["TOOL ",e.jsx(d,{})]}),e.jsxs("th",{className:n,children:["RISK ",e.jsx(d,{})]}),s&&e.jsxs(e.Fragment,{children:[e.jsx("th",{className:n,children:"RESOLUTION"}),e.jsx("th",{className:"pb-2.5"})]})]})}),e.jsx("tbody",{children:j.map((i,o)=>e.jsxs("tr",{className:"border-b border-neutral-100 dark:border-neutral-800/60 hover:bg-neutral-50 dark:hover:bg-neutral-900/40 transition-colors",children:[e.jsx("td",{className:"py-3 pr-4 text-sm text-neutral-600 dark:text-neutral-400 whitespace-nowrap",children:i.timestamp}),!s&&e.jsx("td",{className:"py-3 pr-4 text-sm font-medium text-neutral-900 dark:text-neutral-100 whitespace-nowrap",children:e.jsxs("span",{className:"inline-flex items-center gap-1.5",children:[i.agent,e.jsx("span",{className:"text-neutral-400 dark:text-neutral-500",children:"›"})]})}),e.jsx("td",{className:"py-3 pr-4 text-sm text-neutral-900 dark:text-neutral-100 whitespace-nowrap font-mono",children:i.tool}),e.jsx("td",{className:"py-3 pr-4 whitespace-nowrap",children:e.jsx(ae,{risk:i.risk})}),s&&e.jsxs(e.Fragment,{children:[e.jsx("td",{className:"py-3 pr-4",children:e.jsxs("div",{className:"relative inline-block",children:[e.jsx("select",{value:se[o]??y[0],onChange:a=>te(k=>({...k,[o]:a.target.value})),className:"appearance-none pl-3 pr-7 py-1.5 text-sm border border-neutral-200 dark:border-neutral-700 rounded bg-white dark:bg-neutral-900 text-neutral-700 dark:text-neutral-300 cursor-pointer focus:outline-none focus:ring-1 focus:ring-neutral-400",children:y.map(a=>e.jsx("option",{value:a,children:a},a))}),e.jsx(Q,{className:"pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 w-3 h-3 text-neutral-400",strokeWidth:1.5})]})}),e.jsx("td",{className:"py-3",children:e.jsx("input",{type:"checkbox",checked:Z[o]??!1,onChange:a=>ee(k=>({...k,[o]:a.target.checked})),className:"w-4 h-4 rounded border-neutral-300 dark:border-neutral-600 accent-neutral-900 dark:accent-neutral-100 cursor-pointer"})})]})]},o))})]})}),e.jsx("div",{className:"h-px bg-neutral-200 dark:bg-neutral-800 mt-0"}),Y&&e.jsxs("div",{className:"mt-3 flex items-center justify-between",children:[l&&!b?e.jsxs("div",{className:"flex items-center gap-2 text-xs text-neutral-600 dark:text-neutral-400",children:[e.jsx(N,{size:16,strokeWidth:1.5,className:"flex-shrink-0"}),l]}):e.jsx("div",{}),R&&e.jsx("div",{className:"text-xs text-neutral-600 dark:text-neutral-400 text-right",children:R})]})]})}X.__docgenInfo={description:"",methods:[],displayName:"EventTable",props:{rows:{required:!0,tsType:{name:"Array",elements:[{name:"EventRow"}],raw:"EventRow[]"},description:""},showResolution:{required:!1,tsType:{name:"boolean"},description:"",defaultValue:{value:"false",computed:!1}},showFilterBar:{required:!1,tsType:{name:"boolean"},description:"",defaultValue:{value:"false",computed:!1}},filterOptions:{required:!1,tsType:{name:"FilterOptions"},description:"",defaultValue:{value:"{}",computed:!1}},showFooter:{required:!1,tsType:{name:"boolean"},description:"",defaultValue:{value:"false",computed:!1}},footerLeft:{required:!1,tsType:{name:"ReactReactNode",raw:"React.ReactNode"},description:""},footerRight:{required:!1,tsType:{name:"ReactReactNode",raw:"React.ReactNode"},description:""}}};const r=[{timestamp:"2025-04-28 14:32:10",agent:"claude-desktop",tool:"read_file",risk:"low"},{timestamp:"2025-04-28 14:31:05",agent:"claude-code",tool:"bash",risk:"medium"},{timestamp:"2025-04-28 14:30:00",agent:"claude-desktop",tool:"http_post",risk:"high"},{timestamp:"2025-04-28 14:28:22",agent:"claude-code",tool:"write_file",risk:"critical"},{timestamp:"2025-04-28 14:25:15",agent:"claude-desktop",tool:"read_file",risk:"low"}],ue={title:"Design System/EventTable",component:X,tags:["autodocs"],parameters:{layout:"padded",docs:{description:{component:"A table displaying tool call events with timestamps, agents, risk levels, and optional resolution controls. Supports filter bar and footer."}}}},p={args:{rows:r}},u={args:{rows:[]}},m={args:{rows:[r[0]]}},h={args:{rows:r,showResolution:!0}},x={args:{rows:r,showFilterBar:!0,filterOptions:{Risk:["Low","Medium","High","Critical"],Agent:["claude-desktop","claude-code"],Tool:["read_file","bash","http_post","write_file"]}}},g={args:{rows:r,showFooter:!0,footerLeft:e.jsx("span",{children:"Showing 5 of 128 events"}),footerRight:e.jsx("span",{children:"Page 1 of 26"})}},w={args:{rows:r,showResolution:!0,showFilterBar:!0,filterOptions:{Risk:["Low","Medium","High","Critical"],Agent:["claude-desktop","claude-code"]},showFooter:!0,footerLeft:e.jsx("span",{children:"Showing 5 of 128 events"}),footerRight:e.jsx("span",{children:"Page 1 of 26"})}},oe=Array.from({length:50},(j,s)=>({timestamp:`2025-04-28 ${String(14-Math.floor(s/60)).padStart(2,"0")}:${String(59-s%60).padStart(2,"0")}:00`,agent:s%3===0?"claude-desktop":"claude-code",tool:["read_file","bash","http_post","write_file","search"][s%5],risk:["low","medium","high","critical"][s%4]})),f={args:{rows:oe,showFooter:!0,footerLeft:e.jsx("span",{children:"Showing 50 of 50 events"})}};var S,F,T;p.parameters={...p.parameters,docs:{...(S=p.parameters)==null?void 0:S.docs,source:{originalSource:`{
  args: {
    rows: sampleRows
  }
}`,...(T=(F=p.parameters)==null?void 0:F.docs)==null?void 0:T.source}}};var _,C,A;u.parameters={...u.parameters,docs:{...(_=u.parameters)==null?void 0:_.docs,source:{originalSource:`{
  args: {
    rows: []
  }
}`,...(A=(C=u.parameters)==null?void 0:C.docs)==null?void 0:A.source}}};var E,M,L;m.parameters={...m.parameters,docs:{...(E=m.parameters)==null?void 0:E.docs,source:{originalSource:`{
  args: {
    rows: [sampleRows[0]]
  }
}`,...(L=(M=m.parameters)==null?void 0:M.docs)==null?void 0:L.source}}};var W,B,O;h.parameters={...h.parameters,docs:{...(W=h.parameters)==null?void 0:W.docs,source:{originalSource:`{
  args: {
    rows: sampleRows,
    showResolution: true
  }
}`,...(O=(B=h.parameters)==null?void 0:B.docs)==null?void 0:O.source}}};var q,D,I;x.parameters={...x.parameters,docs:{...(q=x.parameters)==null?void 0:q.docs,source:{originalSource:`{
  args: {
    rows: sampleRows,
    showFilterBar: true,
    filterOptions: {
      Risk: ["Low", "Medium", "High", "Critical"],
      Agent: ["claude-desktop", "claude-code"],
      Tool: ["read_file", "bash", "http_post", "write_file"]
    }
  }
}`,...(I=(D=x.parameters)==null?void 0:D.docs)==null?void 0:I.source}}};var P,V,H;g.parameters={...g.parameters,docs:{...(P=g.parameters)==null?void 0:P.docs,source:{originalSource:`{
  args: {
    rows: sampleRows,
    showFooter: true,
    footerLeft: <span>Showing 5 of 128 events</span>,
    footerRight: <span>Page 1 of 26</span>
  }
}`,...(H=(V=g.parameters)==null?void 0:V.docs)==null?void 0:H.source}}};var z,$,U;w.parameters={...w.parameters,docs:{...(z=w.parameters)==null?void 0:z.docs,source:{originalSource:`{
  args: {
    rows: sampleRows,
    showResolution: true,
    showFilterBar: true,
    filterOptions: {
      Risk: ["Low", "Medium", "High", "Critical"],
      Agent: ["claude-desktop", "claude-code"]
    },
    showFooter: true,
    footerLeft: <span>Showing 5 of 128 events</span>,
    footerRight: <span>Page 1 of 26</span>
  }
}`,...(U=($=w.parameters)==null?void 0:$.docs)==null?void 0:U.source}}};var G,K,J;f.parameters={...f.parameters,docs:{...(G=f.parameters)==null?void 0:G.docs,source:{originalSource:`{
  args: {
    rows: manyRows,
    showFooter: true,
    footerLeft: <span>Showing 50 of 50 events</span>
  }
}`,...(J=(K=f.parameters)==null?void 0:K.docs)==null?void 0:J.source}}};const me=["Default","Empty","SingleRow","WithResolution","WithFilterBar","WithFooter","FullFeatured","ManyRows"];export{p as Default,u as Empty,w as FullFeatured,f as ManyRows,m as SingleRow,x as WithFilterBar,g as WithFooter,h as WithResolution,me as __namedExportsOrder,ue as default};
