import {createRoot} from 'react-dom/client';
import Page from './app/page';
import './app/globals.css';
createRoot(document.getElementById('root')!).render(<><Page/><div style={{position:'fixed',bottom:4,right:8,zIndex:8,pointerEvents:'none',fontSize:11,background:'#154a3e',color:'white',padding:'4px 10px',borderRadius:12}}>Demonstração · Dados de teste</div></>);
