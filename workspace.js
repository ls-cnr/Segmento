window.workspaceDemo=(svg,part,ease)=>{
 const ink='#172238',frames=window.canvasFrames;
 const keys=Object.keys(frames).map(Number).reverse();
 const canvas=part(svg,'g',{transform:'translate(0 -126)'});
 const caret=part(svg,'path',{stroke:'#2f7cf6','stroke-width':2});
 let previous;
 const cursor=part(svg,'path',{d:'M0 0L4 33L12 24L20 39L27 35L19 21L32 20Z',fill:ink,stroke:'white','stroke-width':2});
 const points=[[0,243,302],[.7,370,273],[1,370,273],[2,471,320],[2.6,300,240],[4,300,240],[4.5,855,240],[6,855,240],[6.7,466,240],[7,466,240],[8.25,686,240],[8.6,686,240],[9.75,346,290],[10.45,902,290],[11.3,585,240],[12.6,903,300],[15.4,903,300],[16,897,284],[16.8,897,229],[17.6,897,284],[18.4,1000,401]];
 return t=>{
 const stage=[0,2.4,6.2,9,11.1,12.7,14.2].filter(v=>v<=t).length-1;
 const frame=keys.find(k=>k<=Math.round(t*20));
 if(previous!==frame){canvas.innerHTML=frames[frame];previous=frame}
 const line=canvas.querySelector('.obj.line');
 line.style.visibility=t<7?'hidden':'visible';
 if(t<8.6)line.querySelector('path').setAttribute('d','M466 366H'+(466+220*ease((t-7)/1.25)));
 const editing=t>=2.6&&t<4.05||t>=4.5&&t<6;
 caret.style.visibility=editing?'visible':'hidden';
 if(editing){
  const node=canvas.querySelectorAll('.obj')[t<4.5?0:1];
  const x=(t<4.5?301:851)+(node.querySelector('text')?.getComputedTextLength()||0)/2;
  caret.setAttribute('d','M'+x+' 222v36');
 }
 const k=points.findIndex(p=>p[0]>t);
 if(k>0){const [a,x,y]=points[k-1],[b,u,v]=points[k],r=ease((t-a)/(b-a));cursor.setAttribute('transform','translate('+(x+r*(u-x))+' '+(y+r*(v-y))+')')}
 cursor.style.opacity=1-ease((t-17.8)*2);
 return t>=18?'Two shapes, one connection':t>=16?'The arrow follows the shape':['Resize and round a shape','Type directly inside each shape','Connect the two shapes','Choose a fill for each shape','Add an arrowhead','Apply a soft shadow','Change the font size and weight'][stage];
 }
};
