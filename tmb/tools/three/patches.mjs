/* patches.mjs — what our three.js does differently from three.js r160, each with its reason. [file, what was there, what is there now]. Read by tools/bake-three.mjs, which
 * will not go on if what was there is not there exactly once. Costs are of one frame in Corrin, Medium (tools/engine.mjs). */
const R = "renderers/WebGLRenderer.js", W = "renderers/webgl/", all = [];
const at = (why, file, ...pairs) => { for (let i = 0; i < pairs.length; i += 2) all.push({ why, file, was: pairs[i], now: pairs[i + 1] }); };

at("A vertex array for each instanced mesh. There was one for each shape, so forty stands of one oak told the card where everything is forty times, every picture (r188 has this).", W + "WebGLBindingStates.js",
  "const state = getBindingState( geometry, program, material );", "const state = getBindingState( geometry, program, material, object );",
  "function getBindingState( geometry, program, material ) {\n\n		const wireframe = ( material.wireframe === true );", "const owned = new WeakMap();\n\n	function getBindingState( geometry, program, material, object ) {\n\n		const wireframe = object.isInstancedMesh === true ? object.id + ( material.wireframe === true ? 0.5 : 0 ) : ( material.wireframe === true );",
  "			state = createBindingState( createVertexArrayObject() );\n			stateMap[ wireframe ] = state;\n", "			state = createBindingState( createVertexArrayObject() );\n			stateMap[ wireframe ] = state;\n			if ( object.isInstancedMesh === true ) { const l = owned.get( object ); if ( l === undefined ) owned.set( object, [ [ stateMap, wireframe ] ] ); else l.push( [ stateMap, wireframe ] ); }\n",
  "	function releaseStatesOfProgram( program ) {", "	function releaseStatesOfObject( object ) {\n\n		const l = owned.get( object ); if ( l === undefined ) return; owned.delete( object );\n		for ( const [ stateMap, key ] of l ) { const s = stateMap[ key ]; if ( s === undefined ) continue; if ( s === currentState ) reset(); deleteVertexArrayObject( s.object ); delete stateMap[ key ]; }\n\n	}\n\n	function releaseStatesOfProgram( program ) {",
  "		releaseStatesOfGeometry: releaseStatesOfGeometry,", "		releaseStatesOfGeometry: releaseStatesOfGeometry,\n		releaseStatesOfObject: releaseStatesOfObject,\n		create: () => createBindingState( createVertexArrayObject() ),\n		adopt: ( s ) => { if ( currentState !== s ) { currentState = s; bindVertexArrayObject( s.object ); } },");
at("", W + "WebGLObjects.js",
  "function WebGLObjects( gl, geometries, attributes, info ) {", "function WebGLObjects( gl, geometries, attributes, info, bindingStates, arena ) {",
  "			geometries.update( buffergeometry );", "			if ( object.still === true && arena.takes( buffergeometry ) ) arena.update( buffergeometry ); else geometries.update( buffergeometry );",
  "		attributes.remove( instancedMesh.instanceMatrix );", "		bindingStates.releaseStatesOfObject( instancedMesh );\n		attributes.remove( instancedMesh.instanceMatrix );");

at("What stands still is drawn from shared pages, many to a call (arena.js).", W + "WebGLGeometries.js",
  "function WebGLGeometries( gl, attributes, info, bindingStates ) {", "function WebGLGeometries( gl, attributes, info, bindingStates, arena ) {",
  "		const geometry = event.target;\n", "		const geometry = event.target;\n		arena.free( geometry );\n");
at("", W + "WebGLShadowMap.js",
  "				renderObject( scene, camera, shadow.camera, light, this.type );\n", "				renderObject( scene, camera, shadow.camera, light, this.type );\n				renderStill( shadow.camera, light, this.type );\n",
  "	function renderObject( object, camera, shadowCamera, light, type ) {", "	/* Kept back while the rest is drawn, by material and make, and then each lot in one go. */\n	const lots = new Map();\n	function renderStill( shadowCamera, light, type ) {\n\n		for ( const l of lots.values() ) { if ( l.length === 0 ) continue; _renderer.drawStill( shadowCamera, null, getDepthMaterial( l[ 0 ].object, l[ 0 ].object.material, light, type ), l, 0, l.length ); l.length = 0; }\n\n	}\n\n	function renderObject( object, camera, shadowCamera, light, type ) {",
  "				object.modelViewMatrix.multiplyMatrices( shadowCamera.matrixWorldInverse, object.matrixWorld );\n\n				const geometry = _objects.update( object );\n				const material = object.material;\n\n				if ( Array.isArray( material ) ) {", "				object.modelViewMatrix.multiplyMatrices( shadowCamera.matrixWorldInverse, object.matrixWorld );\n\n				const geometry = _objects.update( object );\n				const material = object.material;\n				const layout = object.still === true ? _renderer.arena.layoutIdOf( geometry ) : 0;\n\n				if ( layout !== 0 && material.visible ) {\n\n					const d = getDepthMaterial( object, material, light, type ), key = ( d.id * 4 + d.side ) * 256 + layout;\n					let l = lots.get( key ); if ( l === undefined ) lots.set( key, l = [] ); l.push( { object, geometry } );\n\n				} else if ( Array.isArray( material ) ) {");
at("", R,
  "import { WebGLBindingStates } from './webgl/WebGLBindingStates.js';", "import { WebGLBindingStates } from './webgl/WebGLBindingStates.js';\nimport { WebGLArena } from './webgl/arena.js';",
  "		let extensions, capabilities, state, info;", "		let extensions, capabilities, state, info, arena;",
  "			geometries = new WebGLGeometries( _gl, attributes, info, bindingStates );\n			objects = new WebGLObjects( _gl, geometries, attributes, info );", "			arena = _this.arena = new WebGLArena( _gl, extensions, info, bindingStates ); const release = bindingStates.releaseStatesOfProgram; bindingStates.releaseStatesOfProgram = ( program ) => { arena.releaseProgram( program ); release( program ); };\n			geometries = new WebGLGeometries( _gl, attributes, info, bindingStates, arena );\n			objects = new WebGLObjects( _gl, geometries, attributes, info, bindingStates, arena );",
  "				if ( object.layers.test( camera.layers ) ) {\n\n					renderObject( object, scene, camera, geometry, material, group );", "				if ( object.still === true && group === null ) {\n\n					const layout = arena.layoutIdOf( geometry );\n\n					if ( layout !== 0 && material.wireframe !== true && object.layers.test( camera.layers ) ) {\n\n						let j = i + 1; for ( ; j < l; j ++ ) { const n = renderList[ j ]; if ( n.object.still !== true || n.material !== renderItem.material || n.group !== null || n.object.receiveShadow !== object.receiveShadow || arena.layoutIdOf( n.geometry ) !== layout ) break; }\n						_this.drawStill( camera, scene, material, renderList, i, j ); i = j - 1; continue;\n\n					}\n\n				}\n\n				if ( object.layers.test( camera.layers ) ) {\n\n					renderObject( object, scene, camera, geometry, material, group );",
  "		function renderObject( object, scene, camera, geometry, material, group ) {\n", "		/* list[ from .. to ): still things of one material and one make, seen from this camera. */\n		this.drawStill = function ( camera, scene, material, list, from, to ) {\n\n			const object = list[ from ].object; object.modelViewMatrix.copy( camera.matrixWorldInverse );\n			const program = setProgram( camera, scene === null ? _emptyScene : scene, list[ from ].geometry, material, object ); state.setMaterial( material, false ); arena.draw( program, list, from, to );\n\n		};\n\n		function renderObject( object, scene, camera, geometry, material, group ) {\n",
  "						if ( sortObjects ) {\n\n							if ( object.boundingSphere !== undefined ) {", "						if ( sortObjects && object.still !== true ) {\n\n							if ( object.boundingSphere !== undefined ) {");
at("A crowd: one mesh with a list of pieces (object.crowd: geometry, first, count), each a different shape, drawn together. The shader knows which it is at by uFrom + gl_DrawID, and looks up whose it is (js/parade.js).", W + "WebGLObjects.js",
  "		const geometry = object.geometry;\n", "		if ( object.crowd !== undefined ) { for ( const e of object.crowd ) { const g = geometries.get( object, e.geometry ); if ( updateMap.get( g ) !== frame && arena.takes( g ) ) { arena.update( g ); updateMap.set( g, frame ); } } return object.geometry; }\n\n		const geometry = object.geometry;\n");
at("", R, "			state.setMaterial( material, frontFaceCW );\n", "			state.setMaterial( material, frontFaceCW );\n\n			if ( object.crowd !== undefined ) { arena.drawList( program, object.crowd ); return; }\n",
  "			const visible = object.layers.test( camera.layers );\n", "			const visible = object.layers.test( camera.layers ) && object.drawnBy !== true; // somebody else draws it\n");
at("", W + "WebGLShadowMap.js", "		const visible = object.layers.test( camera.layers );\n", "		const visible = object.layers.test( camera.layers ) && object.drawnBy !== true;\n");
at("", W + "WebGLProgram.js", "		versionString = '#version 300 es\\n';\n", "		versionString = '#version 300 es\\n';\n		if ( vertexShader.includes( 'gl_DrawID' ) ) versionString += '#extension GL_ANGLE_multi_draw : require\\n';\n");
at("What is baked in place has its ball in the right place already.", "math/Frustum.js",
  "	intersectsObject( object ) {\n", "	intersectsObject( object ) {\n\n		if ( object.still === true ) { const g = object.geometry; if ( g.boundingSphere === null ) g.computeBoundingSphere(); return this.intersectsSphere( g.boundingSphere ); }\n");

at("Nobody's bones are sent again until one of them has moved, and a bone is worked out in thirty-six multiplications for sixty-four.", "objects/Skeleton.js",
  "			_offsetMatrix.multiplyMatrices( matrix, boneInverses[ i ] );\n			_offsetMatrix.toArray( boneMatrices, i * 16 );\n\n		}\n\n		if ( boneTexture !== null ) {", "			const a = matrix.elements, b = boneInverses[ i ].elements, o = i * 16;\n			for ( let c = 0; c < 4; c ++ ) {\n\n				const x = b[ c * 4 ], y = b[ c * 4 + 1 ], z = b[ c * 4 + 2 ], w = c === 3 ? 1 : 0, k = o + c * 4, p = boneMatrices[ k ], q = boneMatrices[ k + 1 ], r = boneMatrices[ k + 2 ];\n				boneMatrices[ k ] = a[ 0 ] * x + a[ 4 ] * y + a[ 8 ] * z + a[ 12 ] * w; boneMatrices[ k + 1 ] = a[ 1 ] * x + a[ 5 ] * y + a[ 9 ] * z + a[ 13 ] * w; boneMatrices[ k + 2 ] = a[ 2 ] * x + a[ 6 ] * y + a[ 10 ] * z + a[ 14 ] * w; boneMatrices[ k + 3 ] = w;\n				if ( p !== boneMatrices[ k ] || q !== boneMatrices[ k + 1 ] || r !== boneMatrices[ k + 2 ] ) moved = true;\n\n			}\n\n		}\n\n		if ( boneTexture !== null && moved ) {",
  "		const boneTexture = this.boneTexture;\n\n		// flatten", "		const boneTexture = this.boneTexture; let moved = false;\n\n		// flatten");
at("What has not moved since it was last looked at is not worked out again, nor is anything hung on it: most of a crowd is standing still, and each of them is some forty bones. Where it was, and on what, is remembered; the bones say when they last moved, and a skeleton whose bones have not is left alone.", "core/Object3D.js",
  "		this.matrix.compose( this.position, this.quaternion, this.scale );\n\n		this.matrixWorldNeedsUpdate = true;", "		const p = this.position, q = this.quaternion, s = this.scale; let w = this.wasAt; if ( w === null ) w = this.wasAt = new Float64Array( 10 ).fill( NaN );\n		if ( w[ 0 ] === p.x && w[ 1 ] === p.y && w[ 2 ] === p.z && w[ 3 ] === q._x && w[ 4 ] === q._y && w[ 5 ] === q._z && w[ 6 ] === q._w && w[ 7 ] === s.x && w[ 8 ] === s.y && w[ 9 ] === s.z && this.wasOn === this.parent && this.isCamera !== true ) return;\n		w[ 0 ] = p.x; w[ 1 ] = p.y; w[ 2 ] = p.z; w[ 3 ] = q._x; w[ 4 ] = q._y; w[ 5 ] = q._z; w[ 6 ] = q._w; w[ 7 ] = s.x; w[ 8 ] = s.y; w[ 9 ] = s.z; this.wasOn = this.parent;\n\n		this.matrix.compose( p, q, s );\n\n		this.matrixWorldNeedsUpdate = true;",
  "		this.matrixWorldNeedsUpdate = false;\n\n		this.layers", "		this.matrixWorldNeedsUpdate = false; this.wasAt = null; this.wasOn = undefined; this.movedAt = 0;\n\n		this.layers",
  "		// update children\n\n		if ( updateChildren === true ) {", "		this.movedAt = ++ moves;\n\n		// update children\n\n		if ( updateChildren === true ) {",
  "let _object3DId = 0;", "let _object3DId = 0, moves = 0;");
at("", "objects/Skeleton.js",
  "		// flatten bone matrices to array", "		let last = 0; for ( let i = 0, il = bones.length; i < il; i ++ ) if ( bones[ i ] && bones[ i ].movedAt > last ) last = bones[ i ].movedAt;\n		if ( last === this.asOf && boneTexture !== null ) return; this.asOf = last;\n\n		// flatten bone matrices to array",
  "		this.boneInverses.length = 0;", "		this.boneInverses.length = 0; this.asOf = - 1;");
at("Places in the world are three rows of numbers and a fourth that is always 0 0 0 1.", "core/Object3D.js",
  "				this.matrixWorld.multiplyMatrices( this.parent.matrixWorld, this.matrix );\n\n			}\n\n			this.matrixWorldNeedsUpdate = false;\n\n			force = true;", "				const a = this.parent.matrixWorld.elements, b = this.matrix.elements, o = this.matrixWorld.elements;\n				const a0 = a[ 0 ], a1 = a[ 1 ], a2 = a[ 2 ], a4 = a[ 4 ], a5 = a[ 5 ], a6 = a[ 6 ], a8 = a[ 8 ], a9 = a[ 9 ], a10 = a[ 10 ];\n				let x = b[ 0 ], y = b[ 1 ], z = b[ 2 ]; o[ 0 ] = a0 * x + a4 * y + a8 * z; o[ 1 ] = a1 * x + a5 * y + a9 * z; o[ 2 ] = a2 * x + a6 * y + a10 * z; o[ 3 ] = 0;\n				x = b[ 4 ]; y = b[ 5 ]; z = b[ 6 ]; o[ 4 ] = a0 * x + a4 * y + a8 * z; o[ 5 ] = a1 * x + a5 * y + a9 * z; o[ 6 ] = a2 * x + a6 * y + a10 * z; o[ 7 ] = 0;\n				x = b[ 8 ]; y = b[ 9 ]; z = b[ 10 ]; o[ 8 ] = a0 * x + a4 * y + a8 * z; o[ 9 ] = a1 * x + a5 * y + a9 * z; o[ 10 ] = a2 * x + a6 * y + a10 * z; o[ 11 ] = 0;\n				x = b[ 12 ]; y = b[ 13 ]; z = b[ 14 ]; o[ 12 ] = a0 * x + a4 * y + a8 * z + a[ 12 ]; o[ 13 ] = a1 * x + a5 * y + a9 * z + a[ 13 ]; o[ 14 ] = a2 * x + a6 * y + a10 * z + a[ 14 ]; o[ 15 ] = 1;\n\n			}\n\n			this.matrixWorldNeedsUpdate = false; this.movedAt = ++ moves;\n\n			force = true;");

at("A material worn by two kinds of thing (a house and a stand of trees, a body and a sword) was looked up from nothing at every change from one to the other: some fifty questions and a long string. Each kind is now remembered (r188 still asks).", R,
  "				program = getProgram( material, scene, object );\n\n			}\n\n			let refreshProgram = false;", `				const sided = material.transparent === true ? material.side : 0, bits = ( object.isBatchedMesh ? 1 : 0 ) | ( object.isInstancedMesh ? 2 : 0 ) | ( object.isInstancedMesh && object.instanceColor !== null ? 4 : 0 ) | ( object.isSkinnedMesh ? 8 : 0 ) | ( vertexAlphas ? 16 : 0 ) | ( vertexTangents ? 32 : 0 ) | ( morphTargets ? 64 : 0 ) | ( morphNormals ? 128 : 0 ) | ( morphColors ? 256 : 0 ) | ( sided << 9 ) | ( toneMapping << 11 ) | ( morphTargetsCount << 15 );
				const kinds = materialProperties.kinds || ( materialProperties.kinds = new Map() ), k = kinds.get( bits ), version = lights.state.version;

				if ( k !== undefined && k.version === material.version && k.lights === version && materialProperties.lightsStateVersion === version && k.fog === fog && k.envMap === envMap && k.colorSpace === colorSpace && k.planes === clipping.numPlanes && k.cuts === clipping.numIntersection ) {

					Object.assign( materialProperties, k.is ); program = materialProperties.currentProgram = k.program; materialProperties.uniformsList = k.uniforms === materialProperties.uniforms ? k.list : null; materialProperties.kind = k;

				} else {

					program = getProgram( material, scene, object ); const m = materialProperties;
					kinds.set( bits, m.kind = { version: material.version, lights: version, fog, envMap, colorSpace, planes: clipping.numPlanes, cuts: clipping.numIntersection, program, uniforms: null, list: null, is: { outputColorSpace: m.outputColorSpace, batching: m.batching, instancing: m.instancing, instancingColor: m.instancingColor, skinning: m.skinning, morphTargets: m.morphTargets, morphNormals: m.morphNormals, morphColors: m.morphColors, morphTargetsCount: m.morphTargetsCount, vertexAlphas: m.vertexAlphas, vertexTangents: m.vertexTangents, toneMapping: m.toneMapping, side: m.side } } );

				}

			}

			let refreshProgram = false;`,
  "				materialProperties.uniformsList = WebGLUniforms.seqWithValue( progUniforms.seq, materialProperties.uniforms );\n", "				materialProperties.uniformsList = WebGLUniforms.seqWithValue( progUniforms.seq, materialProperties.uniforms );\n				const k = materialProperties.kind; if ( k !== undefined && k.program === materialProperties.currentProgram ) { k.uniforms = materialProperties.uniforms; k.list = materialProperties.uniformsList; }\n",
  "			materialProperties.toneMapping = parameters.toneMapping;\n", "			materialProperties.toneMapping = parameters.toneMapping;\n			materialProperties.side = material.side;\n",
  "				} else if ( materialProperties.toneMapping !== toneMapping ) {", "				} else if ( material.transparent === true && materialProperties.side !== material.side ) {\n\n					needsProgramChange = true;\n\n				} else if ( materialProperties.toneMapping !== toneMapping ) {",
  "				material.side = BackSide;\n				material.needsUpdate = true;\n				_this.renderBufferDirect( camera, scene, geometry, material, object, group );\n\n				material.side = FrontSide;\n				material.needsUpdate = true;", "				material.side = BackSide; // the side is part of which kind it is, and nothing need be thrown away\n				_this.renderBufferDirect( camera, scene, geometry, material, object, group );\n\n				material.side = FrontSide;");
at("The matrix for normals is worked out for those who ask for it.", R,
  "			object.normalMatrix.getNormalMatrix( object.modelViewMatrix );\n\n			material.onBeforeRender(", "			material.onBeforeRender(",
  "			p_uniforms.setValue( _gl, 'normalMatrix', object.normalMatrix );", "			if ( p_uniforms.map.normalMatrix !== undefined ) p_uniforms.setValue( _gl, 'normalMatrix', object.normalMatrix.getNormalMatrix( object.modelViewMatrix ) );",
  "			if ( object.isSkinnedMesh ) {\n\n				p_uniforms.setOptional( _gl, object, 'bindMatrix' );", "			if ( refreshMaterial ) textures.nextTurn();\n\n			if ( object.isSkinnedMesh ) {\n\n				p_uniforms.setOptional( _gl, object, 'bindMatrix' );");
at("A texture keeps the place it was put in. They were dealt out from nought for each material, so the same dozen were picked up and put down again five hundred times a picture; now the shader is told where to look.", W + "WebGLTextures.js",
  "	function allocateTextureUnit() {\n\n		const textureUnit = textureUnits;", `	const homes = new WeakMap(), inUnit = [], turnOf = [], usedAt = [], ownerOf = []; let turn = 1, clock = 0;

	/** Another program, or another material: what the last one looked at may be put away. */
	function nextTurn() { turn ++; }

	function allocateTextureUnit( texture, asks ) {

		if ( texture !== undefined ) {

			let u = homes.get( texture );
			if ( u === undefined || inUnit[ u ] !== texture ) {

				u = asks.unit; if ( u === undefined || ownerOf[ u ] !== asks || turnOf[ u ] !== turn ) { let old = Infinity; u = - 1; for ( let i = 0; i < capabilities.maxTextures; i ++ ) { if ( turnOf[ i ] === turn ) continue; const t = usedAt[ i ] || 0; if ( t < old ) { old = t; u = i; } } if ( u < 0 ) { console.warn( 'THREE.WebGLTextures: more textures than this GPU has units, ' + capabilities.maxTextures ); u = 0; } }
				homes.set( texture, u ); inUnit[ u ] = texture; ownerOf[ u ] = asks;

			}

			turnOf[ u ] = turn; usedAt[ u ] = ++ clock; asks.unit = u; return u;

		}

		const textureUnit = textureUnits;`,
  "	this.allocateTextureUnit = allocateTextureUnit;", "	this.allocateTextureUnit = allocateTextureUnit;\n	this.nextTurn = nextTurn;");
at("", W + "WebGLUniforms.js",
  "	const cache = this.cache;\n	const unit = textures.allocateTextureUnit();\n\n	if ( cache[ 0 ] !== unit ) {\n\n		gl.uniform1i( this.addr, unit );\n		cache[ 0 ] = unit;\n\n	}\n\n	const emptyTexture2D = ( this.type === gl.SAMPLER_2D_SHADOW ) ? emptyShadowTexture : emptyTexture;\n\n	textures.setTexture2D( v || emptyTexture2D, unit );", "	const cache = this.cache;\n	v = v || ( ( this.type === gl.SAMPLER_2D_SHADOW ) ? emptyShadowTexture : emptyTexture );\n	const unit = textures.allocateTextureUnit( v, this );\n\n	if ( cache[ 0 ] !== unit ) {\n\n		gl.uniform1i( this.addr, unit );\n		cache[ 0 ] = unit;\n\n	}\n\n	textures.setTexture2D( v, unit );",
  ...[["setTexture3D", "empty3dTexture"], ["setTextureCube", "emptyCubeTexture"], ["setTexture2DArray", "emptyArrayTexture"]].flatMap(([f, e]) => [`	const unit = textures.allocateTextureUnit();\n\n	if ( cache[ 0 ] !== unit ) {\n\n		gl.uniform1i( this.addr, unit );\n		cache[ 0 ] = unit;\n\n	}\n\n	textures.${f}( v || ${e}, unit );`, `	v = v || ${e}; const unit = textures.allocateTextureUnit( v, this );\n\n	if ( cache[ 0 ] !== unit ) {\n\n		gl.uniform1i( this.addr, unit );\n		cache[ 0 ] = unit;\n\n	}\n\n	textures.${f}( v, unit );`]),
  "function allocTexUnits( textures, n ) {", "function allocTexUnits( textures, n, v, none, asks ) {",
  "		r[ i ] = textures.allocateTextureUnit();", "		r[ i ] = textures.allocateTextureUnit( v[ i ] || none, asks.each === undefined ? ( asks.each = [ {}, {}, {}, {} ] )[ i ] : asks.each[ i ] || ( asks.each[ i ] = {} ) );",
  ...[["setTexture2D", "emptyTexture"], ["setTexture3D", "empty3dTexture"], ["setTextureCube", "emptyCubeTexture"], ["setTexture2DArray", "emptyArrayTexture"]].flatMap(([f, e]) => [`	const units = allocTexUnits( textures, n );\n\n	if ( ! arraysEqual( cache, units ) ) {\n\n		gl.uniform1iv( this.addr, units );\n\n		copyArray( cache, units );\n\n	}\n\n	for ( let i = 0; i !== n; ++ i ) {\n\n		textures.${f}(`, `	const units = allocTexUnits( textures, n, v, ${e}, this );\n\n	if ( ! arraysEqual( cache, units ) ) {\n\n		gl.uniform1iv( this.addr, units );\n\n		copyArray( cache, units );\n\n	}\n\n	for ( let i = 0; i !== n; ++ i ) {\n\n		textures.${f}(`]));
at("A phone's card works in tiles and carries each out to memory when it is done. The smoothed picture's depth and its several samples are never looked at again: said here to every phone on Android, where r160 (and r188) says it to one maker's headset with the same browser and cards.", W + "WebGLTextures.js",
  "/OculusBrowser/g.test( navigator.userAgent )", "/OculusBrowser|Android/.test( navigator.userAgent )");
export default all;
