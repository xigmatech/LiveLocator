import { registerRootComponent } from 'expo';
import './src/tracking'; // registers background task at module scope
import App from './App';

registerRootComponent(App);
