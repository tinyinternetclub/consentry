import{j as e,r as j}from"./iframe-B4RuRoaR.js";import{C as R}from"./chevron-down-Bdk2qpvy.js";import"./preload-helper-C1FmrZbK.js";import"./createLucideIcon-BNYHY06u.js";function p({options:n,value:u,onChange:c,placeholder:D="Select...",className:k=""}){return e.jsxs("div",{className:`relative ${k}`,children:[e.jsxs("select",{value:u,onChange:a=>c(a.target.value),className:"w-full appearance-none rounded-lg border border-slate-200 bg-white px-3 py-2 pr-8 text-sm text-slate-700 focus:border-teal-500 focus:ring-1 focus:ring-teal-500/30 focus:outline-none transition-colors",children:[e.jsx("option",{value:"",children:D}),n.map(a=>e.jsx("option",{value:a.value,children:a.label},a.value))]}),e.jsx(R,{className:"pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400",strokeWidth:1.5})]})}p.__docgenInfo={description:"",methods:[],displayName:"Select",props:{options:{required:!0,tsType:{name:"Array",elements:[{name:"SelectOption"}],raw:"SelectOption[]"},description:""},value:{required:!0,tsType:{name:"string"},description:""},onChange:{required:!0,tsType:{name:"signature",type:"function",raw:"(value: string) => void",signature:{arguments:[{type:{name:"string"},name:"value"}],return:{name:"void"}}},description:""},placeholder:{required:!1,tsType:{name:"string"},description:"",defaultValue:{value:"'Select...'",computed:!1}},className:{required:!1,tsType:{name:"string"},description:"",defaultValue:{value:"''",computed:!1}}}};const{fn:i}=__STORYBOOK_MODULE_TEST__,d=[{value:"allow",label:"Allow"},{value:"deny",label:"Deny"},{value:"prompt",label:"Prompt User"}],M={title:"Design System/Select",component:p,tags:["autodocs"],parameters:{layout:"centered",docs:{description:{component:"A styled native select dropdown with a custom chevron icon. Accepts an array of value/label options."}}},argTypes:{onChange:{action:"changed"}}},l={args:{options:d,value:"",onChange:i(),placeholder:"Select an action..."}},o={args:{options:d,value:"allow",onChange:i(),placeholder:"Select..."}},r={render:function(){const[u,c]=j.useState("");return e.jsx(p,{options:d,value:u,onChange:c,placeholder:"Select an action..."})}},t={args:{options:[{value:"allow",label:"Allow"},{value:"deny",label:"Deny"},{value:"prompt",label:"Prompt User"},{value:"log",label:"Log Only"},{value:"rate_limit",label:"Rate Limit"},{value:"budget",label:"Apply Budget"},{value:"webhook",label:"Send Webhook"},{value:"dry_run",label:"Dry Run"},{value:"escalate",label:"Escalate"},{value:"quarantine",label:"Quarantine"},{value:"notify_admin",label:"Notify Admin"},{value:"require_mfa",label:"Require MFA"},{value:"shadow",label:"Shadow Mode"},{value:"block_session",label:"Block Session"},{value:"archive",label:"Archive"}],value:"",onChange:i(),placeholder:"Choose a policy action..."}},s={args:{options:[{value:"1",label:"Allow all read operations from trusted agents only"},{value:"2",label:"Deny write operations to sensitive directories with logging enabled"},{value:"3",label:"Prompt user for approval on every external network request"}],value:"",onChange:i(),placeholder:"Select a policy rule..."},decorators:[n=>e.jsx("div",{className:"w-80",children:e.jsx(n,{})})]};var v,m,g;l.parameters={...l.parameters,docs:{...(v=l.parameters)==null?void 0:v.docs,source:{originalSource:`{
  args: {
    options: sampleOptions,
    value: "",
    onChange: fn(),
    placeholder: "Select an action..."
  }
}`,...(g=(m=l.parameters)==null?void 0:m.docs)==null?void 0:g.source}}};var b,h,y;o.parameters={...o.parameters,docs:{...(b=o.parameters)==null?void 0:b.docs,source:{originalSource:`{
  args: {
    options: sampleOptions,
    value: "allow",
    onChange: fn(),
    placeholder: "Select..."
  }
}`,...(y=(h=o.parameters)==null?void 0:h.docs)==null?void 0:y.source}}};var f,S,w;r.parameters={...r.parameters,docs:{...(f=r.parameters)==null?void 0:f.docs,source:{originalSource:`{
  render: function Render() {
    const [value, setValue] = useState("");
    return <Select options={sampleOptions} value={value} onChange={setValue} placeholder="Select an action..." />;
  }
}`,...(w=(S=r.parameters)==null?void 0:S.docs)==null?void 0:w.source}}};var _,x,C;t.parameters={...t.parameters,docs:{...(_=t.parameters)==null?void 0:_.docs,source:{originalSource:`{
  args: {
    options: [{
      value: "allow",
      label: "Allow"
    }, {
      value: "deny",
      label: "Deny"
    }, {
      value: "prompt",
      label: "Prompt User"
    }, {
      value: "log",
      label: "Log Only"
    }, {
      value: "rate_limit",
      label: "Rate Limit"
    }, {
      value: "budget",
      label: "Apply Budget"
    }, {
      value: "webhook",
      label: "Send Webhook"
    }, {
      value: "dry_run",
      label: "Dry Run"
    }, {
      value: "escalate",
      label: "Escalate"
    }, {
      value: "quarantine",
      label: "Quarantine"
    }, {
      value: "notify_admin",
      label: "Notify Admin"
    }, {
      value: "require_mfa",
      label: "Require MFA"
    }, {
      value: "shadow",
      label: "Shadow Mode"
    }, {
      value: "block_session",
      label: "Block Session"
    }, {
      value: "archive",
      label: "Archive"
    }],
    value: "",
    onChange: fn(),
    placeholder: "Choose a policy action..."
  }
}`,...(C=(x=t.parameters)==null?void 0:x.docs)==null?void 0:C.source}}};var A,O,q;s.parameters={...s.parameters,docs:{...(A=s.parameters)==null?void 0:A.docs,source:{originalSource:`{
  args: {
    options: [{
      value: "1",
      label: "Allow all read operations from trusted agents only"
    }, {
      value: "2",
      label: "Deny write operations to sensitive directories with logging enabled"
    }, {
      value: "3",
      label: "Prompt user for approval on every external network request"
    }],
    value: "",
    onChange: fn(),
    placeholder: "Select a policy rule..."
  },
  decorators: [Story => <div className="w-80">
        <Story />
      </div>]
}`,...(q=(O=s.parameters)==null?void 0:O.docs)==null?void 0:q.source}}};const V=["Default","WithValue","Interactive","ManyOptions","LongLabels"];export{l as Default,r as Interactive,s as LongLabels,t as ManyOptions,o as WithValue,V as __namedExportsOrder,M as default};
