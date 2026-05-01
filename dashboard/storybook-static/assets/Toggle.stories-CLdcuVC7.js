import{j as t,r as A}from"./iframe-B4RuRoaR.js";import"./preload-helper-C1FmrZbK.js";function g({enabled:a,onChange:n,label:e,description:d,disabled:p=!1}){return t.jsxs("div",{className:"flex items-center justify-between gap-3",children:[(e||d)&&t.jsxs("div",{className:"flex-1 min-w-0",children:[e&&t.jsx("p",{className:"text-sm font-medium text-slate-700",children:e}),d&&t.jsx("p",{className:"text-xs text-slate-500 mt-0.5",children:d})]}),t.jsx("button",{type:"button",role:"switch","aria-checked":a,disabled:p,onClick:()=>n(!a),className:`relative inline-flex h-5 w-9 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none focus:ring-2 focus:ring-teal-500/40 focus:ring-offset-2 ${p?"opacity-50 cursor-not-allowed":""} ${a?"bg-teal-600":"bg-slate-200"}`,children:t.jsx("span",{className:`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${a?"translate-x-4":"translate-x-0"}`})})]})}g.__docgenInfo={description:"",methods:[],displayName:"Toggle",props:{enabled:{required:!0,tsType:{name:"boolean"},description:""},onChange:{required:!0,tsType:{name:"signature",type:"function",raw:"(enabled: boolean) => void",signature:{arguments:[{type:{name:"boolean"},name:"enabled"}],return:{name:"void"}}},description:""},label:{required:!1,tsType:{name:"string"},description:""},description:{required:!1,tsType:{name:"string"},description:""},disabled:{required:!1,tsType:{name:"boolean"},description:"",defaultValue:{value:"false",computed:!1}}}};const{fn:l,userEvent:b,within:N,expect:u}=__STORYBOOK_MODULE_TEST__,q={title:"Design System/Toggle",component:g,tags:["autodocs"],parameters:{layout:"centered",docs:{description:{component:"A switch control with optional label and description. Supports disabled state."}}},argTypes:{onChange:{action:"toggled"}},decorators:[a=>t.jsx("div",{className:"w-80",children:t.jsx(a,{})})]},s={args:{enabled:!0,onChange:l(),label:"Enable notifications",description:"Receive alerts when high-risk events occur."}},r={args:{enabled:!1,onChange:l(),label:"Enable notifications",description:"Receive alerts when high-risk events occur."}},o={args:{enabled:!0,onChange:l()}},i={args:{enabled:!1,onChange:l(),label:"Auto-approve trusted agents",description:"This setting is locked by your administrator.",disabled:!0}},c={render:function(){const[n,e]=A.useState(!1);return t.jsx(g,{enabled:n,onChange:e,label:"Enable notifications",description:"Receive alerts when high-risk events occur."})},play:async({canvasElement:a})=>{const e=N(a).getByRole("switch");await u(e).toHaveAttribute("aria-checked","false"),await b.click(e),await u(e).toHaveAttribute("aria-checked","true"),await b.click(e),await u(e).toHaveAttribute("aria-checked","false")}};var h,m,f;s.parameters={...s.parameters,docs:{...(h=s.parameters)==null?void 0:h.docs,source:{originalSource:`{
  args: {
    enabled: true,
    onChange: fn(),
    label: "Enable notifications",
    description: "Receive alerts when high-risk events occur."
  }
}`,...(f=(m=s.parameters)==null?void 0:m.docs)==null?void 0:f.source}}};var v,w,x;r.parameters={...r.parameters,docs:{...(v=r.parameters)==null?void 0:v.docs,source:{originalSource:`{
  args: {
    enabled: false,
    onChange: fn(),
    label: "Enable notifications",
    description: "Receive alerts when high-risk events occur."
  }
}`,...(x=(w=r.parameters)==null?void 0:w.docs)==null?void 0:x.source}}};var y,k,E;o.parameters={...o.parameters,docs:{...(y=o.parameters)==null?void 0:y.docs,source:{originalSource:`{
  args: {
    enabled: true,
    onChange: fn()
  }
}`,...(E=(k=o.parameters)==null?void 0:k.docs)==null?void 0:E.source}}};var T,C,S;i.parameters={...i.parameters,docs:{...(T=i.parameters)==null?void 0:T.docs,source:{originalSource:`{
  args: {
    enabled: false,
    onChange: fn(),
    label: "Auto-approve trusted agents",
    description: "This setting is locked by your administrator.",
    disabled: true
  }
}`,...(S=(C=i.parameters)==null?void 0:C.docs)==null?void 0:S.source}}};var j,R,_;c.parameters={...c.parameters,docs:{...(j=c.parameters)==null?void 0:j.docs,source:{originalSource:`{
  render: function Render() {
    const [enabled, setEnabled] = useState(false);
    return <Toggle enabled={enabled} onChange={setEnabled} label="Enable notifications" description="Receive alerts when high-risk events occur." />;
  },
  play: async ({
    canvasElement
  }) => {
    const canvas = within(canvasElement);
    const toggle = canvas.getByRole("switch");
    await expect(toggle).toHaveAttribute("aria-checked", "false");
    await userEvent.click(toggle);
    await expect(toggle).toHaveAttribute("aria-checked", "true");
    await userEvent.click(toggle);
    await expect(toggle).toHaveAttribute("aria-checked", "false");
  }
}`,...(_=(R=c.parameters)==null?void 0:R.docs)==null?void 0:_.source}}};const O=["Enabled","Disabled","WithoutLabel","DisabledState","Interactive"];export{r as Disabled,i as DisabledState,s as Enabled,c as Interactive,o as WithoutLabel,O as __namedExportsOrder,q as default};
