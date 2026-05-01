import{j as c}from"./iframe-B4RuRoaR.js";import{B as E}from"./Button-PPVQRgMp.js";import{A as N,a as F}from"./arrow-right-is9zt_qx.js";import{S as _}from"./settings-B_zlcETL.js";import"./preload-helper-C1FmrZbK.js";import"./utils-C8nBGPD0.js";import"./createLucideIcon-BNYHY06u.js";const K={title:"Design System/Button",component:E,tags:["autodocs"],parameters:{layout:"centered",docs:{description:{component:"Primary action button with variant styles, optional icon, and full-width mode."}}},argTypes:{variant:{control:"select",options:["primary","secondary","outline"]},size:{control:"select",options:["default"]},fullWidth:{control:"boolean"},iconPosition:{control:"select",options:["left","right"]},disabled:{control:"boolean"},onClick:{action:"clicked"}}},r={args:{variant:"primary",children:"Button"}},n={args:{variant:"secondary",children:"Button"}},o={args:{variant:"outline",children:"Button"}},a={args:{variant:"primary",icon:N,iconPosition:"right",children:"Next"}},e={args:{variant:"secondary",icon:F,iconPosition:"left",children:"Previous"}},t={args:{variant:"outline",icon:_,children:"Settings"}},s={args:{variant:"primary",children:"Button",disabled:!0}},i={args:{variant:"primary",fullWidth:!0,icon:N,children:"Open Dashboard"},decorators:[k=>c.jsx("div",{className:"w-80",children:c.jsx(k,{})})]};var d,l,m;r.parameters={...r.parameters,docs:{...(d=r.parameters)==null?void 0:d.docs,source:{originalSource:`{
  args: {
    variant: "primary",
    children: "Button"
  }
}`,...(m=(l=r.parameters)==null?void 0:l.docs)==null?void 0:m.source}}};var p,u,g;n.parameters={...n.parameters,docs:{...(p=n.parameters)==null?void 0:p.docs,source:{originalSource:`{
  args: {
    variant: "secondary",
    children: "Button"
  }
}`,...(g=(u=n.parameters)==null?void 0:u.docs)==null?void 0:g.source}}};var h,y,v;o.parameters={...o.parameters,docs:{...(h=o.parameters)==null?void 0:h.docs,source:{originalSource:`{
  args: {
    variant: "outline",
    children: "Button"
  }
}`,...(v=(y=o.parameters)==null?void 0:y.docs)==null?void 0:v.source}}};var S,f,B;a.parameters={...a.parameters,docs:{...(S=a.parameters)==null?void 0:S.docs,source:{originalSource:`{
  args: {
    variant: "primary",
    icon: ArrowRight,
    iconPosition: "right",
    children: "Next"
  }
}`,...(B=(f=a.parameters)==null?void 0:f.docs)==null?void 0:B.source}}};var b,P,w;e.parameters={...e.parameters,docs:{...(b=e.parameters)==null?void 0:b.docs,source:{originalSource:`{
  args: {
    variant: "secondary",
    icon: ArrowLeft,
    iconPosition: "left",
    children: "Previous"
  }
}`,...(w=(P=e.parameters)==null?void 0:P.docs)==null?void 0:w.source}}};var W,x,O;t.parameters={...t.parameters,docs:{...(W=t.parameters)==null?void 0:W.docs,source:{originalSource:`{
  args: {
    variant: "outline",
    icon: Settings,
    children: "Settings"
  }
}`,...(O=(x=t.parameters)==null?void 0:x.docs)==null?void 0:O.source}}};var A,I,R;s.parameters={...s.parameters,docs:{...(A=s.parameters)==null?void 0:A.docs,source:{originalSource:`{
  args: {
    variant: "primary",
    children: "Button",
    disabled: true
  }
}`,...(R=(I=s.parameters)==null?void 0:I.docs)==null?void 0:R.source}}};var D,j,L;i.parameters={...i.parameters,docs:{...(D=i.parameters)==null?void 0:D.docs,source:{originalSource:`{
  args: {
    variant: "primary",
    fullWidth: true,
    icon: ArrowRight,
    children: "Open Dashboard"
  },
  decorators: [Story => <div className="w-80">
        <Story />
      </div>]
}`,...(L=(j=i.parameters)==null?void 0:j.docs)==null?void 0:L.source}}};const M=["Primary","Secondary","Outline","WithIconRight","WithIconLeft","IconOnly","Disabled","FullWidth"];export{s as Disabled,i as FullWidth,t as IconOnly,o as Outline,r as Primary,n as Secondary,e as WithIconLeft,a as WithIconRight,M as __namedExportsOrder,K as default};
