import './globals.css';import type {Metadata} from 'next';
export const metadata:Metadata={title:'Capitol Signal | Congressional Research',description:'Source-attributed congressional communications intelligence.'};
export default function Layout({children}:{children:React.ReactNode}){return <html lang="en"><body>{children}</body></html>;}
