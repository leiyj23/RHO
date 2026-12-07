/* Editorial event annotations verified against the delivered clips, in source-relative seconds. */
export const policy = [{
  id:'cup-handover-preliminary', name:'Cup handover', video:'./media/policy.mp4', poster:'./media/policy-poster.webp', duration:17.5,
  events:[
    {time:1.50,title:'Initial target',description:'The partner presents an open hand in the shared workspace.'},
    {time:8.76,title:'Human changes target',description:'With the cup already lifted, the partner draws the receiving hand inward and turns the palm.'},
    {time:9.72,title:'Robot adapts',description:'The visible gripper approach changes direction toward the new hand position.'},
    {time:10.92,title:'Successful handover',description:'The gripper releases the cup; the partner holds it independently.'}
  ]
}];
export const fancy = {
  duration:24, events:[
    {time:0,title:'Rear RGB-D',description:'The recorded interaction begins at the rear RealSense D435 viewpoint.',camera:0},
    {time:4.4,title:'3D transition · Rear to ego',description:'The rear image dissolves into moving geometry as the virtual camera travels to the robot viewpoint.',camera:0,flight:true},
    {time:10.2,title:'Robot-Centric View',description:'The view arrives at the robot and blends back to the Ego ZED recording.',camera:1},
    {time:13.7,title:'3D transition · Ego to external',description:'A second continuous camera move connects the robot viewpoint to external stereo.',camera:1,flight:true},
    {time:18.8,title:'External Stereo View',description:'The virtual camera arrives at the external ZED viewpoint and returns to the real recording.',camera:2}
  ]
};
export const teaser = {
  model:{title:'ρ-WAM',copy:'Jointly modeling human motion, visual dynamics, and robot actions makes human motion explicit in the prediction problem. At test time, the robot predicts human motion alongside its own actions.',link:'#method',cta:'See the method preview'},
  question:{title:'Generalization and online adaptation',copy:'We investigate two hypotheses: shared articulated geometry can help transfer across human partners, and predicting future human motion can support adaptation when behavior changes mid-interaction.',link:'#dynamics',cta:'Explore interaction timing'},
  data:{title:'ρ-Interact',copy:'Recordings span different physical roles, partners, and controlled task variations, with human motion represented in the robot frame. The preview clips are illustrations.',link:'#atlas',cta:'Open the Interaction Atlas'}
};
export const dynamics = [
  {
    id:'reactive',title:'Reactive',tagline:'Respond once the person is ready.',
    definition:'The person establishes a clear receiving pose before the robot begins to act.',
    concept:[{lane:0,t:.37,label:'Ready'},{lane:1,t:.59,label:'Start'}],
    demo:'T001_mode_001',example:'Stable cup handover', evidence:'In this dataset recording, the hand is presented before visible gripper advance.',
    events:[{time:3,title:'Hand presented'},{time:6,title:'Gripper advances'},{time:23,title:'Cup received'}]
  },
  {
    id:'adaptive',title:'Adaptive',tagline:'Adjust while the interaction is underway.',
    definition:'The robot has already started when the person changes their behavior. The robot then adjusts its ongoing action.',
    concept:[{lane:1,t:.20,label:'Start'},{lane:0,t:.50,label:'Change'},{lane:1,t:.72,label:'Adjust'}],
    demo:'T001_mode_005',example:'Hand switch during cup handover', evidence:'The person switches receiving hands after the robot enters the workspace. The gripper later approaches the newly presented hand.',
    events:[{time:4.5,title:'Gripper enters'},{time:11.5,title:'Hand switches'},{time:13.5,title:'Approach changes'}]
  },
  {
    id:'anticipatory',title:'Anticipatory',tagline:'Act on an early cue, before the person is ready.',
    definition:'The robot starts after a detectable cue but before the person finishes forming the full interaction pose.',
    concept:[{lane:0,t:.23,label:'Cue'},{lane:1,t:.50,label:'Start'},{lane:0,t:.77,label:'Ready'}],
    demo:'T001_mode_003',example:'Related slow-reach recording', evidence:'The arm is visible while the person is still raising the hand.',
    events:[{time:.33,title:'Hand begins rising'},{time:.73,title:'Arm in view'},{time:1.67,title:'Hand raised'}]
  }
];
