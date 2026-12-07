import { createRoot } from 'react-dom/client';
import { bootstrap } from './bootstrap';
import 'uikit/dist/css/uikit.min.css';

const root = document.getElementById('rest-tester');
if (root) {
    createRoot(root).render(<>
        <header className="uk-flex uk-flex-between uk-flex-wrap uk-flex-middle uk-margin-bottom">
            <h1>REST Tester</h1>
            <nav aria-label="Host navigation" className="uk-flex uk-flex-wrap uk-grid-small">
                <a className="uk-button uk-button-default" href={bootstrap.urls.admin}>Back to admin</a>
                <a className="uk-button uk-button-default" href={bootstrap.urls.logout}>Log out</a>
            </nav>
        </header>
        <p>Signed in as <strong>{bootstrap.identity.displayName}</strong></p>
        <section className="uk-card uk-card-default uk-card-body" aria-label="Request workspace">
            <h2 className="uk-h3">Request workspace</h2>
            <p>The request composer will be available in the next phase.</p>
        </section>
    </>);
}
