import{j as e,r as J}from"./iframe-B4RuRoaR.js";import{c as v}from"./utils-C8nBGPD0.js";import{M as Q}from"./monitor-6jGDJEex.js";import{c as se}from"./createLucideIcon-BNYHY06u.js";import{S as X}from"./shield-CSP5VvJx.js";import{S as Z}from"./shield-check-BiYsjaOQ.js";import"./preload-helper-C1FmrZbK.js";/**
 * @license lucide-react v0.344.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const k=se("Terminal",[["polyline",{points:"4 17 10 11 4 5",key:"akl6gq"}],["line",{x1:"12",x2:"20",y1:"19",y2:"19",key:"q2wloq"}]]);function s({type:r,selected:t,onToggle:a,icon:y,iconStrokeWidth:n=1.5,title:$,description:b,badge:C,detail:f,children:ee,disabled:c,className:te}){const re=t?"border-[#9CCCD0] bg-[#9CCCD0]/20 dark:bg-[#9CCCD0]/30":"border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 hover:border-neutral-300 dark:hover:border-neutral-600",ae=t?"bg-[#9CCCD0] text-white":"bg-neutral-100 dark:bg-neutral-800 text-neutral-500 dark:text-neutral-400",ne=oe=>{if(c)return;const h=oe.target;h.closest("button")||h.closest("code")||h.closest("input")||a()};return e.jsxs("div",{className:v("w-full rounded-md border transition-all duration-200 cursor-pointer",re,c&&"opacity-50 cursor-not-allowed",te),onClick:ne,children:[e.jsx("input",{type:r,id:"",checked:t,onChange:c?void 0:a,disabled:c,className:"sr-only"}),e.jsxs("div",{className:"p-5 space-y-4",children:[e.jsxs("div",{className:"flex items-start gap-4",children:[e.jsx("div",{className:v("w-10 h-10 rounded-lg flex items-center justify-center flex-shrink-0",ae),children:e.jsx(y,{className:"w-5 h-5",strokeWidth:n})}),e.jsxs("div",{className:"flex-1 min-w-0",children:[e.jsxs("div",{className:"flex items-center gap-2",children:[e.jsx("h3",{className:"text-sm font-semibold text-neutral-900 dark:text-neutral-100",children:$}),C&&e.jsx("span",{className:"text-[10px] font-semibold uppercase tracking-wider text-teal-600 dark:text-teal-400 bg-teal-100 dark:bg-teal-950/50 px-1.5 py-0.5 rounded",children:C})]}),b&&e.jsx("div",{className:"text-xs text-neutral-500 dark:text-neutral-400 font-normal mt-1 leading-relaxed",children:b}),f&&e.jsx("p",{className:"text-xs text-neutral-500 dark:text-neutral-500 mt-3 leading-relaxed",children:f})]})]}),r==="checkbox"&&t&&ee]})]})}s.__docgenInfo={description:"",methods:[],displayName:"SelectableCard",props:{type:{required:!0,tsType:{name:"union",raw:'"checkbox" | "radio"',elements:[{name:"literal",value:'"checkbox"'},{name:"literal",value:'"radio"'}]},description:""},selected:{required:!0,tsType:{name:"boolean"},description:""},onToggle:{required:!0,tsType:{name:"signature",type:"function",raw:"() => void",signature:{arguments:[],return:{name:"void"}}},description:""},icon:{required:!0,tsType:{name:"ReactElementType",raw:"React.ElementType"},description:""},iconStrokeWidth:{required:!1,tsType:{name:"number"},description:"",defaultValue:{value:"1.5",computed:!1}},title:{required:!0,tsType:{name:"string"},description:""},description:{required:!1,tsType:{name:"ReactReactNode",raw:"React.ReactNode"},description:""},badge:{required:!1,tsType:{name:"string"},description:""},detail:{required:!1,tsType:{name:"string"},description:""},children:{required:!1,tsType:{name:"ReactReactNode",raw:"React.ReactNode"},description:""},disabled:{required:!1,tsType:{name:"boolean"},description:""},className:{required:!1,tsType:{name:"string"},description:""}}};const{fn:o,userEvent:S,within:ce,expect:w}=__STORYBOOK_MODULE_TEST__,xe={title:"Design System/SelectableCard",component:s,tags:["autodocs"],parameters:{layout:"centered",docs:{description:{component:"A card that acts as a checkbox or radio input. Clicking anywhere on the card toggles selection. Supports icons, badges, detail text, and expandable children."}}},argTypes:{onToggle:{action:"toggled"},icon:{control:!1}},decorators:[r=>e.jsx("div",{className:"w-96",children:e.jsx(r,{})})]},i={args:{type:"checkbox",selected:!1,onToggle:o(),icon:Q,title:"Claude Desktop",description:"Consentry will auto-detect your config and wrap your MCP servers automatically."}},d={args:{type:"checkbox",selected:!0,onToggle:o(),icon:k,title:"Claude Code",description:"Add the Consentry hook to your Claude Code settings to monitor remote connectors."}},l={args:{type:"checkbox",selected:!0,onToggle:o(),icon:k,title:"Claude Code",description:"Expanded content appears below when selected."},render:r=>e.jsx(s,{...r,children:e.jsx("div",{className:"rounded-lg bg-neutral-900 text-neutral-300 p-3 text-xs font-mono",children:`{
  "hooks": { ... }
}`})})},p={args:{type:"radio",selected:!1,onToggle:o(),icon:X,title:"Strict",description:"Maximum safety. All actions require explicit consent.",detail:"Every file write, web request, shell command, and server action will be blocked until you approve."}},u={args:{type:"radio",selected:!0,onToggle:o(),icon:Z,title:"Balanced",description:"Smart defaults. Blocks risky actions, allows safer ones.",detail:"Writes, requests to unknown sites, and risky actions require your approval.",badge:"Recommended"}},m={args:{type:"checkbox",selected:!1,onToggle:o(),icon:Q,title:"Claude Desktop",description:"This option is currently unavailable.",disabled:!0}},g={render:function(){const[t,a]=J.useState(!1);return e.jsx(s,{type:"checkbox",selected:t,onToggle:()=>a(!t),icon:k,title:"Claude Code",description:"Click anywhere on the card to toggle."})},play:async({canvasElement:r})=>{const t=ce(r),a=t.getByText("Claude Code").closest("div[class*='border']");await S.click(a),await w(t.getByRole("checkbox")).toBeChecked(),await S.click(a),await w(t.getByRole("checkbox")).not.toBeChecked()}},x={render:function(){const[t,a]=J.useState("balanced"),y=[{key:"strict",icon:X,title:"Strict",description:"Maximum safety."},{key:"balanced",icon:Z,title:"Balanced",description:"Smart defaults.",badge:"Recommended"}];return e.jsx("div",{className:"space-y-3",children:y.map(n=>e.jsx(s,{type:"radio",selected:t===n.key,onToggle:()=>a(n.key),icon:n.icon,title:n.title,description:n.description,badge:n.badge},n.key))})}};var T,R,q;i.parameters={...i.parameters,docs:{...(T=i.parameters)==null?void 0:T.docs,source:{originalSource:`{
  args: {
    type: "checkbox",
    selected: false,
    onToggle: fn(),
    icon: Monitor,
    title: "Claude Desktop",
    description: "Consentry will auto-detect your config and wrap your MCP servers automatically."
  }
}`,...(q=(R=i.parameters)==null?void 0:R.docs)==null?void 0:q.source}}};var N,j,B;d.parameters={...d.parameters,docs:{...(N=d.parameters)==null?void 0:N.docs,source:{originalSource:`{
  args: {
    type: "checkbox",
    selected: true,
    onToggle: fn(),
    icon: Terminal,
    title: "Claude Code",
    description: "Add the Consentry hook to your Claude Code settings to monitor remote connectors."
  }
}`,...(B=(j=d.parameters)==null?void 0:j.docs)==null?void 0:B.source}}};var E,D,M;l.parameters={...l.parameters,docs:{...(E=l.parameters)==null?void 0:E.docs,source:{originalSource:`{
  args: {
    type: "checkbox",
    selected: true,
    onToggle: fn(),
    icon: Terminal,
    title: "Claude Code",
    description: "Expanded content appears below when selected."
  },
  render: args => <SelectableCard {...args}>
      <div className="rounded-lg bg-neutral-900 text-neutral-300 p-3 text-xs font-mono">
        {'{\\n  "hooks": { ... }\\n}'}
      </div>
    </SelectableCard>
}`,...(M=(D=l.parameters)==null?void 0:D.docs)==null?void 0:M.source}}};var _,I,W;p.parameters={...p.parameters,docs:{...(_=p.parameters)==null?void 0:_.docs,source:{originalSource:`{
  args: {
    type: "radio",
    selected: false,
    onToggle: fn(),
    icon: Shield,
    title: "Strict",
    description: "Maximum safety. All actions require explicit consent.",
    detail: "Every file write, web request, shell command, and server action will be blocked until you approve."
  }
}`,...(W=(I=p.parameters)==null?void 0:I.docs)==null?void 0:W.source}}};var A,O,U;u.parameters={...u.parameters,docs:{...(A=u.parameters)==null?void 0:A.docs,source:{originalSource:`{
  args: {
    type: "radio",
    selected: true,
    onToggle: fn(),
    icon: ShieldCheck,
    title: "Balanced",
    description: "Smart defaults. Blocks risky actions, allows safer ones.",
    detail: "Writes, requests to unknown sites, and risky actions require your approval.",
    badge: "Recommended"
  }
}`,...(U=(O=u.parameters)==null?void 0:O.docs)==null?void 0:U.source}}};var G,L,P;m.parameters={...m.parameters,docs:{...(G=m.parameters)==null?void 0:G.docs,source:{originalSource:`{
  args: {
    type: "checkbox",
    selected: false,
    onToggle: fn(),
    icon: Monitor,
    title: "Claude Desktop",
    description: "This option is currently unavailable.",
    disabled: true
  }
}`,...(P=(L=m.parameters)==null?void 0:L.docs)==null?void 0:P.source}}};var K,V,Y;g.parameters={...g.parameters,docs:{...(K=g.parameters)==null?void 0:K.docs,source:{originalSource:`{
  render: function Render() {
    const [selected, setSelected] = useState(false);
    return <SelectableCard type="checkbox" selected={selected} onToggle={() => setSelected(!selected)} icon={Terminal} title="Claude Code" description="Click anywhere on the card to toggle." />;
  },
  play: async ({
    canvasElement
  }) => {
    const canvas = within(canvasElement);
    const card = canvas.getByText("Claude Code").closest("div[class*='border']")!;
    await userEvent.click(card);
    await expect(canvas.getByRole("checkbox")).toBeChecked();
    await userEvent.click(card);
    await expect(canvas.getByRole("checkbox")).not.toBeChecked();
  }
}`,...(Y=(V=g.parameters)==null?void 0:V.docs)==null?void 0:Y.source}}};var z,F,H;x.parameters={...x.parameters,docs:{...(z=x.parameters)==null?void 0:z.docs,source:{originalSource:`{
  render: function Render() {
    const [selected, setSelected] = useState<string>("balanced");
    const options = [{
      key: "strict",
      icon: Shield,
      title: "Strict",
      description: "Maximum safety."
    }, {
      key: "balanced",
      icon: ShieldCheck,
      title: "Balanced",
      description: "Smart defaults.",
      badge: "Recommended"
    }];
    return <div className="space-y-3">
        {options.map(opt => <SelectableCard key={opt.key} type="radio" selected={selected === opt.key} onToggle={() => setSelected(opt.key)} icon={opt.icon} title={opt.title} description={opt.description} badge={opt.badge} />)}
      </div>;
  }
}`,...(H=(F=x.parameters)==null?void 0:F.docs)==null?void 0:H.source}}};const ye=["CheckboxUnselected","CheckboxSelected","CheckboxWithChildren","RadioUnselected","RadioSelected","Disabled","InteractiveCheckbox","InteractiveRadioGroup"];export{d as CheckboxSelected,i as CheckboxUnselected,l as CheckboxWithChildren,m as Disabled,g as InteractiveCheckbox,x as InteractiveRadioGroup,u as RadioSelected,p as RadioUnselected,ye as __namedExportsOrder,xe as default};
