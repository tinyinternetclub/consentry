import{r as g,j as a}from"./iframe-B4RuRoaR.js";import"./preload-helper-C1FmrZbK.js";function y({steps:t,currentStep:e,isReachable:r,onStepClick:c}){const n=g.useRef(null);return g.useEffect(()=>{if(n.current){const s=n.current.querySelectorAll("button")[e];s&&s.scrollIntoView({behavior:"smooth",block:"nearest",inline:"center"})}},[e]),a.jsx("div",{className:"overflow-x-auto scrollbar-thin mt-4",children:a.jsxs("nav",{ref:n,className:"relative flex items-end gap-7",style:{minWidth:"max-content"},children:[a.jsx("div",{className:"absolute bottom-0 left-0 right-0 h-px bg-neutral-100 dark:bg-neutral-800 opacity-0"}),t.map((o,s)=>{const b=r(s);return a.jsxs("button",{onClick:()=>{b&&c(s)},disabled:!b,className:`relative text-[13px] pb-0  md:pb-1.5 leading-7 md:leading-5 transition-colors ${s===e?"font-normal text-neutral-900 dark:text-neutral-100":"font-normal "+(b?"text-neutral-500 hover:text-neutral-700 dark:hover:text-neutral-300 cursor-pointer":"text-neutral-500 dark:text-neutral-600 cursor-default")}`,children:[o,s===e&&a.jsx("span",{className:"absolute -bottom-[1px] left-0 right-0 h-[2px] bg-neutral-900 dark:bg-neutral-100"})]},o)})]})})}y.__docgenInfo={description:"",methods:[],displayName:"StepTabs",props:{steps:{required:!0,tsType:{name:"Array",elements:[{name:"string"}],raw:"string[]"},description:""},currentStep:{required:!0,tsType:{name:"number"},description:""},isReachable:{required:!0,tsType:{name:"signature",type:"function",raw:"(i: number) => boolean",signature:{arguments:[{type:{name:"number"},name:"i"}],return:{name:"boolean"}}},description:""},onStepClick:{required:!0,tsType:{name:"signature",type:"function",raw:"(i: number) => void",signature:{arguments:[{type:{name:"number"},name:"i"}],return:{name:"void"}}},description:""}}};const{fn:i,userEvent:S,within:W,expect:A}=__STORYBOOK_MODULE_TEST__,O={title:"Design System/SmallTabs",component:y,tags:["autodocs"],parameters:{layout:"padded",docs:{description:{component:"Horizontal tab bar for step-based navigation. Tabs can be enabled or disabled via the isReachable callback, and the active tab shows an underline indicator."}}},argTypes:{onStepClick:{action:"stepClick"},isReachable:{description:"Callback that determines if a tab at index i is clickable",control:!1},currentStep:{description:"Zero-based index of the active tab",control:{type:"number",min:0}}}},l={args:{steps:["Welcome","Connect","Preset","Ready"],currentStep:0,isReachable:()=>!0,onStepClick:i()}},p={args:{steps:["Welcome","Connect","Preset","Ready"],onStepClick:i()},render:function(e){const[r,c]=g.useState(0);return a.jsx(y,{steps:e.steps,currentStep:r,isReachable:n=>n<=r+1,onStepClick:n=>{var o;c(n),(o=e.onStepClick)==null||o.call(e,n)}})},play:async({canvasElement:t})=>{const e=W(t),r=e.getByRole("button",{name:"Connect"});await S.click(r),await A(r).not.toBeDisabled();const c=e.getByRole("button",{name:"Preset"});await S.click(c);const n=e.getByRole("button",{name:"Ready"});await S.click(n)}},u={args:{steps:["Setup","Done"],currentStep:0,isReachable:()=>!0,onStepClick:i()}},d={args:{steps:["Welcome","Account","Connect","Configure","Policies","Agents","Review","Deploy"],currentStep:3,isReachable:t=>t<=4,onStepClick:i()},decorators:[t=>a.jsx("div",{className:"w-80",children:a.jsx(t,{})})]},m={args:{steps:["Welcome","Connect","Preset","Ready"],currentStep:0,isReachable:t=>t===0,onStepClick:i()}};var f,h,R;l.parameters={...l.parameters,docs:{...(f=l.parameters)==null?void 0:f.docs,source:{originalSource:`{
  args: {
    steps: ["Welcome", "Connect", "Preset", "Ready"],
    currentStep: 0,
    isReachable: () => true,
    onStepClick: fn()
  }
}`,...(R=(h=l.parameters)==null?void 0:h.docs)==null?void 0:R.source}}};var v,C,k;p.parameters={...p.parameters,docs:{...(v=p.parameters)==null?void 0:v.docs,source:{originalSource:`{
  args: {
    steps: ["Welcome", "Connect", "Preset", "Ready"],
    onStepClick: fn()
  },
  render: function Render(args) {
    const [currentStep, setCurrentStep] = useState(0);
    return <SmallTabs steps={args.steps} currentStep={currentStep} isReachable={i => i <= currentStep + 1} onStepClick={i => {
      setCurrentStep(i);
      args.onStepClick?.(i);
    }} />;
  },
  play: async ({
    canvasElement
  }) => {
    const canvas = within(canvasElement);
    const connectTab = canvas.getByRole("button", {
      name: "Connect"
    });
    await userEvent.click(connectTab);
    await expect(connectTab).not.toBeDisabled();
    const presetTab = canvas.getByRole("button", {
      name: "Preset"
    });
    await userEvent.click(presetTab);
    const readyTab = canvas.getByRole("button", {
      name: "Ready"
    });
    await userEvent.click(readyTab);
  }
}`,...(k=(C=p.parameters)==null?void 0:C.docs)==null?void 0:k.source}}};var x,T,w;u.parameters={...u.parameters,docs:{...(x=u.parameters)==null?void 0:x.docs,source:{originalSource:`{
  args: {
    steps: ["Setup", "Done"],
    currentStep: 0,
    isReachable: () => true,
    onStepClick: fn()
  }
}`,...(w=(T=u.parameters)==null?void 0:T.docs)==null?void 0:w.source}}};var D,E,j;d.parameters={...d.parameters,docs:{...(D=d.parameters)==null?void 0:D.docs,source:{originalSource:`{
  args: {
    steps: ["Welcome", "Account", "Connect", "Configure", "Policies", "Agents", "Review", "Deploy"],
    currentStep: 3,
    isReachable: (i: number) => i <= 4,
    onStepClick: fn()
  },
  decorators: [Story => <div className="w-80">
        <Story />
      </div>]
}`,...(j=(E=d.parameters)==null?void 0:E.docs)==null?void 0:j.source}}};var B,P,_;m.parameters={...m.parameters,docs:{...(B=m.parameters)==null?void 0:B.docs,source:{originalSource:`{
  args: {
    steps: ["Welcome", "Connect", "Preset", "Ready"],
    currentStep: 0,
    isReachable: (i: number) => i === 0,
    onStepClick: fn()
  }
}`,...(_=(P=m.parameters)==null?void 0:P.docs)==null?void 0:_.source}}};const I=["Default","Interactive","TwoSteps","ManySteps","AllDisabled"];export{m as AllDisabled,l as Default,p as Interactive,d as ManySteps,u as TwoSteps,I as __namedExportsOrder,O as default};
