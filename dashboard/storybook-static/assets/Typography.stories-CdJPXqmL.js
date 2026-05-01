import{r as D,j as e}from"./iframe-B4RuRoaR.js";import{c as F}from"./utils-C8nBGPD0.js";import"./preload-helper-C1FmrZbK.js";const U={normal:"font-normal",medium:"font-medium",semibold:"font-semibold"},_={hero:{as:"h1",className:"font-normal text-neutral-900 dark:text-neutral-100 leading-tight break-all text-[18px] min-[400px]:text-[24px] sm:text-[22px]",allowedWeights:["normal","medium"]},h1:{as:"h1",className:"font-normal text-neutral-900 dark:text-neutral-100 leading-tight tracking-tight text-[22px] min-[400px]:text-[25px] sm:text-[28px]",allowedWeights:["normal","medium"]},h2:{as:"h2",className:"font-normal text-neutral-900 dark:text-neutral-100 break-all text-[15px] sm:text-lg",allowedWeights:["normal","medium","semibold"]},h3:{as:"h3",className:"font-normal text-neutral-900 dark:text-neutral-100 leading-snug break-all md:break-normal text-[15px]",allowedWeights:["normal","medium","semibold"]},lead:{as:"p",className:"font-normal text-neutral-600 dark:text-neutral-300 leading-[1.6] text-[13px] min-[400px]:text-sm",allowedWeights:["normal","medium"]},body:{as:"p",className:"font-normal text-neutral-700 dark:text-neutral-400",allowedWeights:["normal","medium"]},muted:{as:"p",className:"text-neutral-500 dark:text-neutral-400",allowedWeights:["normal","medium"]},small:{as:"small",className:"text-xs font-medium text-neutral-500 dark:text-neutral-400",allowedWeights:["normal","medium","semibold"]},code:{as:"code",className:"text-[11px] bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 font-normal px-1 py-0.5 rounded font-mono",allowedWeights:["normal","medium"]},state:{as:"span",className:"text-neutral-500 dark:text-neutral-400 text-[13px]",allowedWeights:["normal","medium"]}},H={default:"text-[13px] min-[400px]:text-[14px]",sm:"text-[13px]"},B={default:"text-[13px] min-[400px]:text-sm",sm:"text-xs"},G={default:"text-[13px]",sm:"text-xs"},J={active:"opacity-50",inactive:""},a=D.forwardRef(({className:I,variant:t="body",as:Y,weight:d,uppercase:q,state:h,size:p="default",...M},V)=>{const m=_[t],L=Y??m.as;return e.jsx(L,{ref:V,className:F(d?m.className.replace(/font-\w+/,""):m.className,d&&U[d],t==="body"&&H[p],t==="muted"&&B[p],t==="state"&&G[p],t==="state"&&h&&J[h],q&&"uppercase tracking-wider",I),...M})});a.displayName="Typography";a.__docgenInfo={description:"",methods:[],displayName:"Typography",props:{variant:{required:!1,tsType:{name:"union",raw:`| "hero"
| "h1"
| "h2"
| "h3"
| "lead"
| "body"
| "muted"
| "small"
| "code"
| "state"`,elements:[{name:"literal",value:'"hero"'},{name:"literal",value:'"h1"'},{name:"literal",value:'"h2"'},{name:"literal",value:'"h3"'},{name:"literal",value:'"lead"'},{name:"literal",value:'"body"'},{name:"literal",value:'"muted"'},{name:"literal",value:'"small"'},{name:"literal",value:'"code"'},{name:"literal",value:'"state"'}]},description:"",defaultValue:{value:'"body"',computed:!1}},as:{required:!1,tsType:{name:"ReactElementType",raw:"React.ElementType"},description:""},weight:{required:!1,tsType:{name:"union",raw:'"normal" | "medium" | "semibold"',elements:[{name:"literal",value:'"normal"'},{name:"literal",value:'"medium"'},{name:"literal",value:'"semibold"'}]},description:""},uppercase:{required:!1,tsType:{name:"boolean"},description:""},state:{required:!1,tsType:{name:"union",raw:'"active" | "inactive"',elements:[{name:"literal",value:'"active"'},{name:"literal",value:'"inactive"'}]},description:""},size:{required:!1,tsType:{name:"union",raw:'"default" | "sm"',elements:[{name:"literal",value:'"default"'},{name:"literal",value:'"sm"'}]},description:"",defaultValue:{value:'"default"',computed:!1}}}};const Z={title:"UI/Typography",component:a,parameters:{layout:"padded",docs:{description:{component:"A single Typography component that covers every text style in the app. Use the `variant` prop to pick a preset, then customize with `weight`, `color` (via className), `size`, `uppercase`, or `state`. The `as` prop overrides the rendered HTML element without changing the visual style."}}},argTypes:{variant:{control:"select",options:["hero","h1","h2","h3","lead","body","muted","small","code","state"]},weight:{control:"select",options:[void 0,"normal","medium","semibold"]},as:{control:"select",options:["h1","h2","h3","h4","p","span","small","code","div"]},uppercase:{control:"boolean"},size:{control:"select",options:["default","sm"]},state:{control:"select",options:[void 0,"active","inactive"]},children:{control:"text"}},args:{children:"The quick brown fox jumps over the lazy dog.",variant:"body"}},n={name:"All Variants",parameters:{controls:{hideNoControlsWarning:!0}},render:()=>e.jsxs("div",{className:"space-y-8",children:[e.jsxs("div",{className:"space-y-1",children:[e.jsx("code",{className:"text-xs text-neutral-400 uppercase tracking-wider",children:"hero"}),e.jsx(a,{variant:"hero",children:"Welcome to Consentry"})]}),e.jsxs("div",{className:"space-y-1",children:[e.jsx("code",{className:"text-xs text-neutral-400 uppercase tracking-wider",children:"h1"}),e.jsx(a,{variant:"h1",children:"Onboarding"})]}),e.jsxs("div",{className:"space-y-1",children:[e.jsx("code",{className:"text-xs text-neutral-400 uppercase tracking-wider",children:"h2"}),e.jsx(a,{variant:"h2",children:"Connect Your AI Client"})]}),e.jsxs("div",{className:"space-y-1",children:[e.jsx("code",{className:"text-xs text-neutral-400 uppercase tracking-wider",children:"h3"}),e.jsx(a,{variant:"h3",children:"Policy Enforcement"})]}),e.jsxs("div",{className:"space-y-1",children:[e.jsx("code",{className:"text-xs text-neutral-400 uppercase tracking-wider",children:"lead"}),e.jsx(a,{variant:"lead",children:"A local MCP policy enforcement layer that prevents out-of-scope actions and surfaces structured consent with rich context."})]}),e.jsxs("div",{className:"space-y-1",children:[e.jsx("code",{className:"text-xs text-neutral-400 uppercase tracking-wider",children:"body"}),e.jsx(a,{variant:"body",children:"A local MCP policy enforcement layer that prevents out-of-scope actions and surfaces structured consent with rich context."})]}),e.jsxs("div",{className:"space-y-1",children:[e.jsx("code",{className:"text-xs text-neutral-400 uppercase tracking-wider",children:"muted"}),e.jsx(a,{variant:"muted",children:"Select the clients you use. You can connect both."})]}),e.jsxs("div",{className:"space-y-1",children:[e.jsx("code",{className:"text-xs text-neutral-400 uppercase tracking-wider",children:"small"}),e.jsx(a,{variant:"small",children:"Email address"})]}),e.jsxs("div",{className:"space-y-1",children:[e.jsx("code",{className:"text-xs text-neutral-400 uppercase tracking-wider",children:"small + uppercase"}),e.jsx(a,{variant:"small",uppercase:!0,children:"Detected Servers"})]}),e.jsxs("div",{className:"space-y-1",children:[e.jsx("code",{className:"text-xs text-neutral-400 uppercase tracking-wider",children:"code"}),e.jsxs(a,{variant:"body",children:["Wrap your config with"," ",e.jsx(a,{variant:"code",children:"consentry hook"})]})]}),e.jsxs("div",{className:"space-y-1",children:[e.jsx("code",{className:"text-xs text-neutral-400 uppercase tracking-wider",children:"state (inactive)"}),e.jsx(a,{variant:"state",state:"inactive",children:"Welcome → Connect → Preset → Ready"})]}),e.jsxs("div",{className:"space-y-1",children:[e.jsx("code",{className:"text-xs text-neutral-400 uppercase tracking-wider",children:"state (active)"}),e.jsx(a,{variant:"state",state:"active",children:"Completed: Connect Step"})]})]})},s={name:"Playground",args:{variant:"body",children:"The quick brown fox jumps over the lazy dog. This text demonstrates the selected variant and any overrides applied via props."}},r={name:"Font Weight Override",parameters:{controls:{hideNoControlsWarning:!0}},render:()=>e.jsxs("div",{className:"space-y-4",children:[e.jsxs("div",{className:"space-y-2",children:[e.jsx("code",{className:"text-xs text-neutral-400 uppercase tracking-wider",children:'variant="body" weight="normal" (default)'}),e.jsx(a,{variant:"body",weight:"normal",children:"This is normal weight body text."})]}),e.jsxs("div",{className:"space-y-2",children:[e.jsx("code",{className:"text-xs text-neutral-400 uppercase tracking-wider",children:'variant="body" weight="medium"'}),e.jsx(a,{variant:"body",weight:"medium",children:"This is medium weight body text."})]}),e.jsxs("div",{className:"space-y-2",children:[e.jsx("code",{className:"text-xs text-neutral-400 uppercase tracking-wider",children:'variant="body" weight="semibold"'}),e.jsx(a,{variant:"body",weight:"semibold",children:"This is semibold body text."})]})]})},i={name:"Semantic Element Override",parameters:{controls:{hideNoControlsWarning:!0}},render:()=>e.jsxs("div",{className:"space-y-4",children:[e.jsxs("div",{className:"space-y-2",children:[e.jsx("code",{className:"text-xs text-neutral-400 uppercase tracking-wider",children:'variant="h2" as="h3" (visually h2, semantically h3)'}),e.jsx(a,{variant:"h2",as:"h3",children:"Connect Your AI Client"})]}),e.jsxs("div",{className:"space-y-2",children:[e.jsx("code",{className:"text-xs text-neutral-400 uppercase tracking-wider",children:'variant="muted" as="span" (inline instead of block)'}),e.jsxs(a,{variant:"body",children:["This sentence has a"," ",e.jsx(a,{variant:"muted",as:"span",children:"muted inline span"})," ","in the middle."]})]})]})},o={name:"Tab State Labels",parameters:{controls:{hideNoControlsWarning:!0}},render:()=>e.jsxs("div",{className:"flex items-center gap-8 p-4 bg-neutral-50 dark:bg-neutral-900 rounded-lg",children:[e.jsx(a,{variant:"state",state:"active",children:"Completed"}),e.jsx(a,{variant:"state",state:"inactive",children:"Current"}),e.jsx(a,{variant:"state",state:"inactive",children:"Future"})]})},c={name:"Custom Color via className",parameters:{controls:{hideNoControlsWarning:!0}},render:()=>e.jsxs("div",{className:"space-y-4",children:[e.jsx(a,{variant:"h2",className:"text-status-blue",children:"Blue Section Header"}),e.jsx(a,{variant:"body",className:"text-status-green",children:"Green body text using a status color."}),e.jsx(a,{variant:"small",className:"text-status-amber",children:"Amber small label."})]})},l={name:"Onboarding Wizard Layout",parameters:{controls:{hideNoControlsWarning:!0}},render:()=>e.jsxs("div",{className:"max-w-[624px] space-y-8",children:[e.jsxs("div",{children:[e.jsx(a,{variant:"h1",children:"Onboarding"}),e.jsx("div",{className:"h-px bg-neutral-200 dark:bg-neutral-800 mt-4"})]}),e.jsxs("div",{className:"flex items-center gap-6 border-b border-neutral-200 dark:border-neutral-800 pb-3",children:[e.jsx(a,{variant:"state",state:"active",children:"Welcome"}),e.jsx(a,{variant:"state",state:"active",children:"Connect"}),e.jsx(a,{variant:"state",state:"inactive",children:"Preset"}),e.jsx(a,{variant:"state",state:"inactive",children:"Ready"})]}),e.jsxs("div",{className:"space-y-4",children:[e.jsx(a,{variant:"hero",children:"Welcome to Consentry"}),e.jsx(a,{variant:"lead",children:"A local MCP policy enforcement layer that prevents out-of-scope actions and surfaces structured consent with rich context."})]}),e.jsxs("div",{className:"grid grid-cols-3 gap-6",children:[e.jsxs("div",{className:"space-y-2",children:[e.jsx(a,{variant:"h3",children:"Policy Enforcement"}),e.jsx(a,{variant:"body",size:"sm",children:"Structured policies with toggles, allowlists across filesystem, and more."})]}),e.jsxs("div",{className:"space-y-2",children:[e.jsx(a,{variant:"h3",children:"Conversational Consent"}),e.jsx(a,{variant:"body",size:"sm",children:"Rich blocking and consent flows via Telegram, Slack, CLI, or any messaging interface."})]}),e.jsxs("div",{className:"space-y-2",children:[e.jsx(a,{variant:"h3",children:"Visual Dashboard"}),e.jsx(a,{variant:"body",size:"sm",children:"Review sessions, events, and policies from a single interface."})]})]}),e.jsxs("div",{className:"space-y-3",children:[e.jsx("div",{className:"h-px bg-neutral-200 dark:bg-neutral-800"}),e.jsxs(a,{variant:"body",children:["This wizard will import your OpenClaw config, set your policy preset, configure server trust, and choose your verbosity preference. Takes about"," ",e.jsx(a,{variant:"body",weight:"semibold",as:"span",children:"2 minutes"}),"."]})]}),e.jsxs("div",{className:"space-y-3",children:[e.jsx(a,{variant:"h2",children:"Connect Your AI Client"}),e.jsx(a,{variant:"muted",children:"Select the clients you use. You can connect both."})]}),e.jsxs("div",{className:"rounded-lg bg-neutral-100 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 p-4 space-y-2",children:[e.jsx(a,{variant:"small",uppercase:!0,children:"settings.json"}),e.jsx("pre",{className:"text-xs text-neutral-600 dark:text-neutral-400 font-mono",children:JSON.stringify({hooks:{PreToolUse:["consentry hook"]}},null,2)}),e.jsxs(a,{variant:"muted",size:"sm",children:["Paste this into"," ",e.jsx(a,{variant:"code",children:"~/.claude/settings.json"})]})]})]})};var y,u,x;n.parameters={...n.parameters,docs:{...(y=n.parameters)==null?void 0:y.docs,source:{originalSource:`{
  name: "All Variants",
  parameters: {
    controls: {
      hideNoControlsWarning: true
    }
  },
  render: () => <div className="space-y-8">
      <div className="space-y-1">
        <code className="text-xs text-neutral-400 uppercase tracking-wider">
          hero
        </code>
        <Typography variant="hero">Welcome to Consentry</Typography>
      </div>
      <div className="space-y-1">
        <code className="text-xs text-neutral-400 uppercase tracking-wider">
          h1
        </code>
        <Typography variant="h1">Onboarding</Typography>
      </div>
      <div className="space-y-1">
        <code className="text-xs text-neutral-400 uppercase tracking-wider">
          h2
        </code>
        <Typography variant="h2">Connect Your AI Client</Typography>
      </div>
      <div className="space-y-1">
        <code className="text-xs text-neutral-400 uppercase tracking-wider">
          h3
        </code>
        <Typography variant="h3">Policy Enforcement</Typography>
      </div>
      <div className="space-y-1">
        <code className="text-xs text-neutral-400 uppercase tracking-wider">
          lead
        </code>
        <Typography variant="lead">
          A local MCP policy enforcement layer that prevents out-of-scope
          actions and surfaces structured consent with rich context.
        </Typography>
      </div>
      <div className="space-y-1">
        <code className="text-xs text-neutral-400 uppercase tracking-wider">
          body
        </code>
        <Typography variant="body">
          A local MCP policy enforcement layer that prevents out-of-scope
          actions and surfaces structured consent with rich context.
        </Typography>
      </div>
      <div className="space-y-1">
        <code className="text-xs text-neutral-400 uppercase tracking-wider">
          muted
        </code>
        <Typography variant="muted">
          Select the clients you use. You can connect both.
        </Typography>
      </div>
      <div className="space-y-1">
        <code className="text-xs text-neutral-400 uppercase tracking-wider">
          small
        </code>
        <Typography variant="small">Email address</Typography>
      </div>
      <div className="space-y-1">
        <code className="text-xs text-neutral-400 uppercase tracking-wider">
          small + uppercase
        </code>
        <Typography variant="small" uppercase>
          Detected Servers
        </Typography>
      </div>
      <div className="space-y-1">
        <code className="text-xs text-neutral-400 uppercase tracking-wider">
          code
        </code>
        <Typography variant="body">
          Wrap your config with{" "}
          <Typography variant="code">consentry hook</Typography>
        </Typography>
      </div>
      <div className="space-y-1">
        <code className="text-xs text-neutral-400 uppercase tracking-wider">
          state (inactive)
        </code>
        <Typography variant="state" state="inactive">
          Welcome &rarr; Connect &rarr; Preset &rarr; Ready
        </Typography>
      </div>
      <div className="space-y-1">
        <code className="text-xs text-neutral-400 uppercase tracking-wider">
          state (active)
        </code>
        <Typography variant="state" state="active">
          Completed: Connect Step
        </Typography>
      </div>
    </div>
}`,...(x=(u=n.parameters)==null?void 0:u.docs)==null?void 0:x.source}}};var v,g,b;s.parameters={...s.parameters,docs:{...(v=s.parameters)==null?void 0:v.docs,source:{originalSource:`{
  name: "Playground",
  args: {
    variant: "body",
    children: "The quick brown fox jumps over the lazy dog. This text demonstrates the selected variant and any overrides applied via props."
  }
}`,...(b=(g=s.parameters)==null?void 0:g.docs)==null?void 0:b.source}}};var N,T,j;r.parameters={...r.parameters,docs:{...(N=r.parameters)==null?void 0:N.docs,source:{originalSource:`{
  name: "Font Weight Override",
  parameters: {
    controls: {
      hideNoControlsWarning: true
    }
  },
  render: () => <div className="space-y-4">
      <div className="space-y-2">
        <code className="text-xs text-neutral-400 uppercase tracking-wider">
          variant="body" weight="normal" (default)
        </code>
        <Typography variant="body" weight="normal">
          This is normal weight body text.
        </Typography>
      </div>
      <div className="space-y-2">
        <code className="text-xs text-neutral-400 uppercase tracking-wider">
          variant="body" weight="medium"
        </code>
        <Typography variant="body" weight="medium">
          This is medium weight body text.
        </Typography>
      </div>
      <div className="space-y-2">
        <code className="text-xs text-neutral-400 uppercase tracking-wider">
          variant="body" weight="semibold"
        </code>
        <Typography variant="body" weight="semibold">
          This is semibold body text.
        </Typography>
      </div>
    </div>
}`,...(j=(T=r.parameters)==null?void 0:T.docs)==null?void 0:j.source}}};var w,f,k;i.parameters={...i.parameters,docs:{...(w=i.parameters)==null?void 0:w.docs,source:{originalSource:`{
  name: "Semantic Element Override",
  parameters: {
    controls: {
      hideNoControlsWarning: true
    }
  },
  render: () => <div className="space-y-4">
      <div className="space-y-2">
        <code className="text-xs text-neutral-400 uppercase tracking-wider">
          variant="h2" as="h3" (visually h2, semantically h3)
        </code>
        <Typography variant="h2" as="h3">
          Connect Your AI Client
        </Typography>
      </div>
      <div className="space-y-2">
        <code className="text-xs text-neutral-400 uppercase tracking-wider">
          variant="muted" as="span" (inline instead of block)
        </code>
        <Typography variant="body">
          This sentence has a{" "}
          <Typography variant="muted" as="span">
            muted inline span
          </Typography>{" "}
          in the middle.
        </Typography>
      </div>
    </div>
}`,...(k=(f=i.parameters)==null?void 0:f.docs)==null?void 0:k.source}}};var C,W,S;o.parameters={...o.parameters,docs:{...(C=o.parameters)==null?void 0:C.docs,source:{originalSource:`{
  name: "Tab State Labels",
  parameters: {
    controls: {
      hideNoControlsWarning: true
    }
  },
  render: () => <div className="flex items-center gap-8 p-4 bg-neutral-50 dark:bg-neutral-900 rounded-lg">
      <Typography variant="state" state="active">
        Completed
      </Typography>
      <Typography variant="state" state="inactive">
        Current
      </Typography>
      <Typography variant="state" state="inactive">
        Future
      </Typography>
    </div>
}`,...(S=(W=o.parameters)==null?void 0:W.docs)==null?void 0:S.source}}};var P,O,z;c.parameters={...c.parameters,docs:{...(P=c.parameters)==null?void 0:P.docs,source:{originalSource:`{
  name: "Custom Color via className",
  parameters: {
    controls: {
      hideNoControlsWarning: true
    }
  },
  render: () => <div className="space-y-4">
      <Typography variant="h2" className="text-status-blue">
        Blue Section Header
      </Typography>
      <Typography variant="body" className="text-status-green">
        Green body text using a status color.
      </Typography>
      <Typography variant="small" className="text-status-amber">
        Amber small label.
      </Typography>
    </div>
}`,...(z=(O=c.parameters)==null?void 0:O.docs)==null?void 0:z.source}}};var A,E,R;l.parameters={...l.parameters,docs:{...(A=l.parameters)==null?void 0:A.docs,source:{originalSource:`{
  name: "Onboarding Wizard Layout",
  parameters: {
    controls: {
      hideNoControlsWarning: true
    }
  },
  render: () => <div className="max-w-[624px] space-y-8">
      {/* Page header */}
      <div>
        <Typography variant="h1">Onboarding</Typography>
        <div className="h-px bg-neutral-200 dark:bg-neutral-800 mt-4" />
      </div>

      {/* Step tabs */}
      <div className="flex items-center gap-6 border-b border-neutral-200 dark:border-neutral-800 pb-3">
        <Typography variant="state" state="active">
          Welcome
        </Typography>
        <Typography variant="state" state="active">
          Connect
        </Typography>
        <Typography variant="state" state="inactive">
          Preset
        </Typography>
        <Typography variant="state" state="inactive">
          Ready
        </Typography>
      </div>

      {/* Welcome section */}
      <div className="space-y-4">
        <Typography variant="hero">Welcome to Consentry</Typography>
        <Typography variant="lead">
          A local MCP policy enforcement layer that prevents out-of-scope
          actions and surfaces structured consent with rich context.
        </Typography>
      </div>

      {/* Feature columns */}
      <div className="grid grid-cols-3 gap-6">
        <div className="space-y-2">
          <Typography variant="h3">Policy Enforcement</Typography>
          <Typography variant="body" size="sm">
            Structured policies with toggles, allowlists across filesystem, and
            more.
          </Typography>
        </div>
        <div className="space-y-2">
          <Typography variant="h3">Conversational Consent</Typography>
          <Typography variant="body" size="sm">
            Rich blocking and consent flows via Telegram, Slack, CLI, or any
            messaging interface.
          </Typography>
        </div>
        <div className="space-y-2">
          <Typography variant="h3">Visual Dashboard</Typography>
          <Typography variant="body" size="sm">
            Review sessions, events, and policies from a single interface.
          </Typography>
        </div>
      </div>

      {/* Divider + setup info */}
      <div className="space-y-3">
        <div className="h-px bg-neutral-200 dark:bg-neutral-800" />
        <Typography variant="body">
          This wizard will import your OpenClaw config, set your policy preset,
          configure server trust, and choose your verbosity preference. Takes
          about{" "}
          <Typography variant="body" weight="semibold" as="span">
            2 minutes
          </Typography>
          .
        </Typography>
      </div>

      {/* Connect step */}
      <div className="space-y-3">
        <Typography variant="h2">Connect Your AI Client</Typography>
        <Typography variant="muted">
          Select the clients you use. You can connect both.
        </Typography>
      </div>

      {/* Code example */}
      <div className="rounded-lg bg-neutral-100 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 p-4 space-y-2">
        <Typography variant="small" uppercase>
          settings.json
        </Typography>
        <pre className="text-xs text-neutral-600 dark:text-neutral-400 font-mono">
          {JSON.stringify({
          hooks: {
            PreToolUse: ["consentry hook"]
          }
        }, null, 2)}
        </pre>
        <Typography variant="muted" size="sm">
          Paste this into{" "}
          <Typography variant="code">~/.claude/settings.json</Typography>
        </Typography>
      </div>
    </div>
}`,...(R=(E=l.parameters)==null?void 0:E.docs)==null?void 0:R.source}}};const $=["Catalog","Playground","WeightOverride","SemanticOverride","StateVariants","CustomColor","OnboardingComposition"];export{n as Catalog,c as CustomColor,l as OnboardingComposition,s as Playground,i as SemanticOverride,o as StateVariants,r as WeightOverride,$ as __namedExportsOrder,Z as default};
