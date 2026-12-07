import { createRoot } from 'react-dom/client';
import 'uikit/dist/css/uikit.min.css';

const root = document.getElementById('rest-tester');
if (root) {
    createRoot(root).render(<h1>REST Tester</h1>);
}
