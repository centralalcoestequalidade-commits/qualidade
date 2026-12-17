// Interpretador pequeno para fórmulas configuradas pelo admin. Não executa JavaScript.
export function evaluate(expression,values){
  const source=String(expression||'').replace(/\s+/g,'');
  if(!source)throw new Error('Fórmula vazia.');
  const tokens=source.match(/(?:\d+(?:[.,]\d+)?)|(?:[a-zA-Z_][a-zA-Z_0-9]*)|[();+*/-]/g)||[];
  if(tokens.join('')!==source)throw new Error('A fórmula contém um símbolo inválido.');
  let i=0;
  const peek=()=>tokens[i];
  const take=()=>tokens[i++];
  function primary(){const t=take();if(t==='-')return -primary();if(t==='+')return primary();if(t==='('){const v=sum();if(take()!==')')throw new Error('Feche os parênteses da fórmula.');return v}if(/^\d/.test(t||''))return Number(t.replace(',','.'));if(/^[a-zA-Z_]/.test(t||'')){if(peek()==='('){take();const args=[];if(peek()!==')'){args.push(sum());while(peek()===';'){take();args.push(sum())}}if(take()!==')')throw new Error('Feche os parênteses da função.');if(t==='media_positivos'){const positive=args.filter(x=>x>0);if(!positive.length)throw new Error('Nenhuma vazão positiva para calcular a média.');return positive.reduce((a,b)=>a+b,0)/positive.length}throw new Error(`Função ${t} não permitida.`)}if(!Object.prototype.hasOwnProperty.call(values,t))throw new Error(`Campo ${t} não encontrado.`);const n=Number(values[t]);if(!Number.isFinite(n))throw new Error(`Campo ${t} não é numérico.`);return n}throw new Error('Fórmula incompleta.')}
  function product(){let v=primary();while(peek()==='*'||peek()==='/'){const op=take(),n=primary();if(op==='/'&&n===0)throw new Error('Divisão por zero na fórmula.');v=op==='*'?v*n:v/n}return v}
  function sum(){let v=product();while(peek()==='+'||peek()==='-'){const op=take(),n=product();v=op==='+'?v+n:v-n}return v}
  const result=sum();if(i!==tokens.length)throw new Error('Confira a sintaxe da fórmula.');if(!Number.isFinite(result))throw new Error('Resultado inválido.');return result;
}
export function validateFormula(expression,keys){
  const dummy=Object.fromEntries(keys.map(k=>[k,2]));
  evaluate(expression,dummy);
}
