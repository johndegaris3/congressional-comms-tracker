import type {ReactNode} from 'react';

export function ResearchShell({children,navigation}:{children:ReactNode;navigation:ReactNode}){
 return <div className="research-app"><a className="skip-link" href="#main-content">Skip to content</a><header className="site-header"><div className="header-inner"><a className="wordmark" href="/" aria-label="Capitol Signal home"><span className="brand-mark" aria-hidden="true">cs<span>↗</span></span><span>Capitol Signal<span className="brand-caption">Congressional research</span></span></a><nav aria-label="Main navigation" className="main-nav">{navigation}</nav><span className="header-note">Public words.<br/>Original sources.</span></div></header><main id="main-content" className="page-content" tabIndex={-1}>{children}</main><footer className="site-footer"><span>Capitol Signal <span className="footer-divider">/</span> The public record, in context.</span><span>Public sources. Original citations. Coverage is never exhaustive.</span></footer></div>;
}
