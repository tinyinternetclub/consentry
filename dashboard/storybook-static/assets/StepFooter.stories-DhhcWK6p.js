import{j as e}from"./iframe-B4RuRoaR.js";import{B as r}from"./Button-PPVQRgMp.js";import{a as x,A as g}from"./arrow-right-is9zt_qx.js";import"./preload-helper-C1FmrZbK.js";import"./utils-C8nBGPD0.js";import"./createLucideIcon-BNYHY06u.js";function m({onBack:u,onNext:l,nextDisabled:f}){return e.jsx("footer",{className:"w-full pb-8 flex-shrink-0",children:e.jsxs("div",{className:"flex items-center justify-between b pt-4 mt-6",children:[e.jsx(r,{variant:"secondary",icon:x,iconPosition:"left",onClick:u,children:"Previous"}),e.jsx(r,{variant:"primary",icon:g,onClick:l,disabled:f,children:"Next"})]})})}m.__docgenInfo={description:"",methods:[],displayName:"StepFooter",props:{onBack:{required:!0,tsType:{name:"signature",type:"function",raw:"() => void",signature:{arguments:[],return:{name:"void"}}},description:""},onNext:{required:!0,tsType:{name:"signature",type:"function",raw:"() => void",signature:{arguments:[],return:{name:"void"}}},description:""},nextDisabled:{required:!1,tsType:{name:"boolean"},description:""}}};const{fn:n}=__STORYBOOK_MODULE_TEST__,_={title:"Design System/StepFooter",component:m,tags:["autodocs"],parameters:{layout:"padded",docs:{description:{component:"Navigation footer with Back and Next buttons for step-based flows."}}},argTypes:{onBack:{action:"back"},onNext:{action:"next"},nextDisabled:{control:"boolean"}}},t={args:{onBack:n(),onNext:n()}},o={args:{onBack:n(),onNext:n(),nextDisabled:!0}};var a,s,i;t.parameters={...t.parameters,docs:{...(a=t.parameters)==null?void 0:a.docs,source:{originalSource:`{
  args: {
    onBack: fn(),
    onNext: fn()
  }
}`,...(i=(s=t.parameters)==null?void 0:s.docs)==null?void 0:i.source}}};var c,d,p;o.parameters={...o.parameters,docs:{...(c=o.parameters)==null?void 0:c.docs,source:{originalSource:`{
  args: {
    onBack: fn(),
    onNext: fn(),
    nextDisabled: true
  }
}`,...(p=(d=o.parameters)==null?void 0:d.docs)==null?void 0:p.source}}};const v=["Default","NextDisabled"];export{t as Default,o as NextDisabled,v as __namedExportsOrder,_ as default};
