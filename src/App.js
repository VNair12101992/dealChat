import logo from './logo.svg';
import './App.css';
import DealChat from './DealChat.tsx';

function App() {
  return (
    <div className="App">
      <span className="App-header">Welcome to the Conflict Resolver</span>
      <DealChat dealId={"DEAL001"}/>
    </div>
  );
}

export default App;
