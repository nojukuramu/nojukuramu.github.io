/* arena.js — the part of our three.js that is new: what stands still is kept in a few big buffers and drawn many pieces to a call.
 *
 * Stock three.js gives each geometry its own buffers, one for each attribute, and draws each mesh with its own call. A town is two hundred meshes in one
 * material that never move, so that is two hundred times the same questions and two hundred round trips through the browser's checks. A mesh that says it is
 * still (mesh.still = true: baked where it stands, its matrix is and stays the identity, nothing hooked on to its drawing, not transparent) is put here:
 *
 *   One place.    Its corners go into a page, a buffer of some two megabytes, all attributes of a corner side by side (what a card's cache likes best). Its triangles
 *                 are counted from the start of the page, so everything in a page can be drawn without anything being bound in between.
 *   Small.        A normal goes in four bytes for twelve, and colour and aux in eight for twelve. A corner of a house was 48 bytes and is 32.
 *   One call.     Neighbours in the sorted list with the same material are drawn by one multiDrawElementsWEBGL, in their order, so near things still hide far ones.
 *                 Where the extension is missing they are drawn one by one, still with nothing bound between.
 *
 * Levels of detail (drawRange), a swapped geometry or index, and needsUpdate on an attribute all go on working. */

const PAGE = 2097152, pack = { normal: 1, color: 1, aux: 1 };

function half( v ) { // to sixteen bits, for browsers without Float16Array

	F32[ 0 ] = v; const x = U32[ 0 ], s = ( x >> 16 ) & 0x8000, e = ( x >> 23 ) & 255, m = x & 0x7fffff;
	if ( e < 103 ) return s; if ( e > 142 ) return s | 0x7bff;
	if ( e < 113 ) return s | ( ( m | 0x800000 ) >> ( 126 - e ) );
	return s | ( ( ( e - 112 ) << 10 ) + ( m >> 13 ) + ( ( m >> 12 ) & 1 ) );

}

const F32 = new Float32Array( 1 ), U32 = new Uint32Array( F32.buffer );
const ten = ( v ) => Math.round( ( v < - 1 ? - 1 : v > 1 ? 1 : v ) * 511 ) & 1023;

/* Room to let: [ start, length ] in order of start. */
function take( free, n ) {

	for ( let i = 0; i < free.length; i ++ ) if ( free[ i ][ 1 ] >= n ) {

		const at = free[ i ][ 0 ]; free[ i ][ 0 ] += n; free[ i ][ 1 ] -= n; if ( free[ i ][ 1 ] === 0 ) free.splice( i, 1 ); return at;

	}

	return - 1;

}

function give( free, at, n ) {

	let i = 0; while ( i < free.length && free[ i ][ 0 ] < at ) i ++; free.splice( i, 0, [ at, n ] );
	if ( i + 1 < free.length && at + n === free[ i + 1 ][ 0 ] ) { free[ i ][ 1 ] += free[ i + 1 ][ 1 ]; free.splice( i + 1, 1 ); }
	if ( i > 0 && free[ i - 1 ][ 0 ] + free[ i - 1 ][ 1 ] === at ) { free[ i - 1 ][ 1 ] += free[ i ][ 1 ]; free.splice( i, 1 ); }

}

function WebGLArena( gl, extensions, info, bindingStates ) {

	const layouts = new Map(), entries = new WeakMap(), known = new WeakSet(); let layoutId = 0, pageId = 0;
	const ext = extensions.has( 'WEBGL_multi_draw' ) ? extensions.get( 'WEBGL_multi_draw' ) : null;
	let staging = new ArrayBuffer( 65536 ), starts = new Int32Array( 256 ), counts = new Int32Array( 256 );

	/* What was made small already goes in as it is. */
	const typeOf = ( a ) => { const r = a.array; return r instanceof Float32Array ? gl.FLOAT : a.isFloat16BufferAttribute === true ? gl.HALF_FLOAT : r instanceof Uint8Array ? gl.UNSIGNED_BYTE : r instanceof Int8Array ? gl.BYTE : r instanceof Uint16Array ? gl.UNSIGNED_SHORT : r instanceof Int16Array ? gl.SHORT : 0; };

	/** Can this geometry be kept here at all? */
	function takes( geometry ) {

		if ( known.has( geometry ) ) return true;
		if ( geometry.index === null || geometry.attributes.position === undefined || geometry.isInstancedBufferGeometry === true || geometry.morphAttributes.position !== undefined ) return false;
		for ( const k in geometry.attributes ) { const a = geometry.attributes[ k ]; if ( a.isBufferAttribute !== true || a.isInstancedBufferAttribute === true || typeOf( a ) === 0 ) return false; }
		known.add( geometry ); return true;

	}

	function layoutOf( geometry ) {

		let key = ''; const A = geometry.attributes, names = Object.keys( A ).sort(); for ( const k of names ) key += k + A[ k ].itemSize + 't' + typeOf( A[ k ] ) + ( A[ k ].normalized ? 'n' : '' ) + ( A[ k ].half === true ? 'h' : '' ) + ',';
		let L = layouts.get( key ); if ( L !== undefined ) return L;
		L = { id: ++ layoutId, stride: 0, parts: [], pages: [], big: A.skinIndex !== undefined }; // a dressed body is ten thousand corners, and a square full of them should be few pages
		for ( const k of names ) {

			const a = A[ k ], n = a.itemSize, f = a.array instanceof Float32Array, how = f && n === 3 && ( pack[ k ] === 1 || a.half === true ) ? ( k === 'normal' ? 1 : 2 ) : f ? 0 : 3;
			L.parts.push( { name: k, how, n, at: L.stride, size: how === 1 || how === 2 ? 4 : n, bytes: n * a.array.BYTES_PER_ELEMENT, type: how === 1 ? gl.INT_2_10_10_10_REV : how === 2 ? gl.HALF_FLOAT : typeOf( a ), norm: how === 1 || a.normalized } );
			L.stride += how === 1 ? 4 : how === 2 ? 8 : ( n * a.array.BYTES_PER_ELEMENT + 3 ) & ~ 3;

		}

		layouts.set( key, L ); return L;

	}

	function newPage( L, vertices, indices ) {

		const V = Math.max( Math.floor( ( L.big ? 3 : 1 ) * PAGE / L.stride ), vertices ), I = Math.max( Math.ceil( V * Math.max( 1.5, indices / vertices ) * 1.1 ), indices ) /* ground has six to a corner and houses two: by whoever comes first, or one runs out while the other stands empty */, p = { L, V, I, vb: gl.createBuffer(), ib: gl.createBuffer(), vaos: new Map(), vfree: [ [ 0, V ] ], ifree: [ [ 0, I ] ], used: 0, id: ++ pageId };
		bindingStates.reset(); // the list of triangles would otherwise be hung on whatever was drawn last
		gl.bindBuffer( gl.ARRAY_BUFFER, p.vb ); gl.bufferData( gl.ARRAY_BUFFER, V * L.stride, gl.STATIC_DRAW );
		gl.bindBuffer( gl.ELEMENT_ARRAY_BUFFER, p.ib ); gl.bufferData( gl.ELEMENT_ARRAY_BUFFER, I * 4, gl.STATIC_DRAW ); L.pages.push( p ); return p;

	}

	function room( bytes ) { if ( staging.byteLength < bytes ) staging = new ArrayBuffer( Math.max( bytes, staging.byteLength * 2 ) ); return staging; }

	function writeVertices( e, geometry ) {

		const L = e.page.L, S = L.stride, n = e.vn, buf = room( n * S ), f = new Float32Array( buf, 0, n * S / 4 ), u = new Uint32Array( buf, 0, n * S / 4 ), h = new Uint16Array( buf, 0, n * S / 2 ), b = new Uint8Array( buf, 0, n * S ), F16 = typeof Float16Array === 'undefined' ? null : new Float16Array( buf, 0, n * S / 2 );
		for ( const q of L.parts ) {

			const a = geometry.attributes[ q.name ].array, m = q.n;
			if ( q.how === 0 ) for ( let i = 0, o = q.at / 4, j = 0; i < n; i ++, o += S / 4 ) for ( let k = 0; k < m; k ++ ) f[ o + k ] = a[ j ++ ];
			else if ( q.how === 1 ) for ( let i = 0, o = q.at / 4, j = 0; i < n; i ++, o += S / 4, j += 3 ) u[ o ] = ten( a[ j ] ) | ( ten( a[ j + 1 ] ) << 10 ) | ( ten( a[ j + 2 ] ) << 20 );
			else if ( q.how === 2 ) { const one = 0x3c00; if ( F16 !== null ) for ( let i = 0, o = q.at / 2, j = 0; i < n; i ++, o += S / 2, j += 3 ) { F16[ o ] = a[ j ]; F16[ o + 1 ] = a[ j + 1 ]; F16[ o + 2 ] = a[ j + 2 ]; h[ o + 3 ] = one; } else for ( let i = 0, o = q.at / 2, j = 0; i < n; i ++, o += S / 2, j += 3 ) { h[ o ] = half( a[ j ] ); h[ o + 1 ] = half( a[ j + 1 ] ); h[ o + 2 ] = half( a[ j + 2 ] ); h[ o + 3 ] = one; } }
			else { const raw = new Uint8Array( a.buffer, a.byteOffset, a.byteLength ), w = q.bytes; for ( let i = 0, o = q.at, j = 0; i < n; i ++, o += S ) for ( let k = 0; k < w; k ++ ) b[ o + k ] = raw[ j ++ ]; }

		}

		gl.bindBuffer( gl.ARRAY_BUFFER, e.page.vb ); gl.bufferSubData( gl.ARRAY_BUFFER, e.v * S, b, 0, n * S );

	}

	function writeIndex( e, index ) {

		const n = index.count, a = index.array, u = new Uint32Array( room( n * 4 ), 0, n ), v = e.v; for ( let i = 0; i < n; i ++ ) u[ i ] = a[ i ] + v;
		gl.bindBuffer( gl.COPY_WRITE_BUFFER, e.page.ib ); gl.bufferSubData( gl.COPY_WRITE_BUFFER, e.i * 4, u, 0, n ); // not as a list of triangles, which would hang it on whatever is bound

	}

	const age = ( l ) => { let n = 0; for ( let i = 0; i < l.length; i ++ ) n += l[ i ].version; return n; };

	/** Here, and as it is now. */
	function update( geometry ) {

		let e = entries.get( geometry ); const index = geometry.index;
		if ( e === undefined ) {

			const L = layoutOf( geometry ), vn = geometry.attributes.position.count, n = index.count; let page = null, v = - 1, i = - 1;
			for ( const p of L.pages ) { v = take( p.vfree, vn ); if ( v < 0 ) continue; i = take( p.ifree, n ); if ( i < 0 ) { give( p.vfree, v, vn ); continue; } page = p; break; }
			if ( page === null ) { page = newPage( L, vn, n ); v = take( page.vfree, vn ); i = take( page.ifree, n ); }
			e = { page, layout: L, v, vn, i, n, parts: Object.values( geometry.attributes ), age: 0, index, iage: index.version }; e.age = age( e.parts ); page.used ++; entries.set( geometry, e ); writeVertices( e, geometry ); writeIndex( e, index ); return;

		}

		const now = age( e.parts ); if ( e.age !== now ) { e.age = now; writeVertices( e, geometry ); }
		if ( e.index !== index || e.iage !== index.version ) {

			if ( index.count > e.n ) { const i = take( e.page.ifree, index.count ); if ( i < 0 ) { free( geometry ); known.add( geometry ); return update( geometry ); } give( e.page.ifree, e.i, e.n ); e.i = i; e.n = index.count; }
			e.index = index; e.iage = index.version; writeIndex( e, index );

		}

	}

	function free( geometry ) {

		const e = entries.get( geometry ); known.delete( geometry ); if ( e === undefined ) return; entries.delete( geometry ); const p = e.page; if ( e.vn ) give( p.vfree, e.v, e.vn ); if ( e.n ) give( p.ifree, e.i, e.n );
		if ( -- p.used === 0 && p.L.pages.length > 1 ) { p.L.pages.splice( p.L.pages.indexOf( p ), 1 ); bindingStates.reset(); for ( const s of p.vaos.values() ) gl.deleteVertexArray( s.object ); gl.deleteBuffer( p.vb ); gl.deleteBuffer( p.ib ); }

	}

	/* A page as one program reads it. */
	function bind( page, program ) {

		let s = page.vaos.get( program.id ); if ( s !== undefined ) { bindingStates.adopt( s ); return; }
		s = bindingStates.create(); page.vaos.set( program.id, s ); bindingStates.adopt( s ); const at = program.getAttributes(), S = page.L.stride;
		gl.bindBuffer( gl.ARRAY_BUFFER, page.vb ); for ( const q of page.L.parts ) { const a = at[ q.name ]; if ( a === undefined || a.location < 0 ) continue; gl.enableVertexAttribArray( a.location ); gl.vertexAttribPointer( a.location, q.size, q.type, q.norm, S, q.at ); }
		gl.bindBuffer( gl.ELEMENT_ARRAY_BUFFER, page.ib );

	}

	let held = 0, total = 0;
	function flush() {

		if ( held === 0 ) return; if ( held === 1 ) gl.drawElements( gl.TRIANGLES, counts[ 0 ], gl.UNSIGNED_INT, starts[ 0 ] ); else if ( ext !== null ) ext.multiDrawElementsWEBGL( gl.TRIANGLES, counts, 0, gl.UNSIGNED_INT, starts, 0, held ); else for ( let i = 0; i < held; i ++ ) gl.drawElements( gl.TRIANGLES, counts[ i ], gl.UNSIGNED_INT, starts[ i ] );
		info.update( total, gl.TRIANGLES, 1 ); held = total = 0;

	}

	/** Draw list[ from .. to ), whose program and state are set already. */
	function draw( program, list, from, to ) {

		let page = null; for ( let k = from; k < to; k ++ ) {

			const g = list[ k ].geometry, e = entries.get( g ), r = g.drawRange, a = Math.max( 0, r.start ), n = Math.min( r.start + r.count, g.index.count ) - a; if ( ! ( n > 0 ) ) continue;
			if ( e.page !== page ) { flush(); page = e.page; bind( page, program ); }
			const s = ( e.i + a ) * 4; total += n; if ( held > 0 && starts[ held - 1 ] + counts[ held - 1 ] * 4 === s ) { counts[ held - 1 ] += n; continue; } // side by side in the page: one piece
			if ( held === starts.length ) { const S = new Int32Array( held * 2 ), C = new Int32Array( held * 2 ); S.set( starts ); C.set( counts ); starts = S; counts = C; } starts[ held ] = s; counts[ held ++ ] = n;

		} flush();

	}

	/** Draw pieces of all shapes, [ { geometry, first, count } ], telling the shader where in its own list each call begins: uFrom + gl_DrawID, or uFrom alone where there is no such thing. */
	function drawList( program, list ) {

		let page = null; const u = program.getUniforms(), from = list.from; const out = ( k ) => {

			if ( held === 0 ) return; if ( ext !== null ) { u.setValue( gl, 'uFrom', from + k - held ); flush(); return; }
			for ( let i = 0; i < held; i ++ ) { u.setValue( gl, 'uFrom', from + k - held + i ); gl.drawElements( gl.TRIANGLES, counts[ i ], gl.UNSIGNED_INT, starts[ i ] ); } info.update( total, gl.TRIANGLES, 1 ); held = total = 0;

		};

		for ( let k = 0; k < list.length; k ++ ) {

			const p = list[ k ], e = entries.get( p.geometry ); if ( e === undefined ) { out( k ); continue; } if ( e.page !== page ) { out( k ); page = e.page; bind( page, program ); }
			if ( held === starts.length ) out( k ); starts[ held ] = ( e.i + p.first ) * 4; counts[ held ++ ] = p.count; total += p.count;

		} out( list.length );

	}

	const pageOf = ( geometry ) => { const e = entries.get( geometry ); return e === undefined ? 0 : e.page.id; };

	function releaseProgram( program ) { for ( const L of layouts.values() ) for ( const p of L.pages ) { const s = p.vaos.get( program.id ); if ( s !== undefined ) { bindingStates.reset(); gl.deleteVertexArray( s.object ); p.vaos.delete( program.id ); } } }

	const layoutIdOf = ( geometry ) => { const e = entries.get( geometry ); return e === undefined ? 0 : e.layout.id; };
	const stats = () => [ ...layouts.values() ].map( ( L ) => ( { stride: L.stride, pages: L.pages.length, pieces: L.pages.reduce( ( n, p ) => n + p.used, 0 ), mb: + ( L.pages.reduce( ( n, p ) => n + p.V * L.stride + p.I * 4, 0 ) / 1048576 ).toFixed( 1 ), full: L.pages.map( ( p ) => + ( 1 - p.vfree.reduce( ( n, q ) => n + q[ 1 ], 0 ) / p.V ).toFixed( 2 ) ) } ) );
	return { takes, update, free, draw, drawList, pageOf, releaseProgram, layoutIdOf, stats };

}

export { WebGLArena };
