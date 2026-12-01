import { mountCurveforge } from './ui/app';
import './styles.css';

const root = document.getElementById('app');
if (root) {
  mountCurveforge(root);
}