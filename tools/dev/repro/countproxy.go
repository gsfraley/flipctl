package main

import (
	"fmt"
	"net/http"
	"net/http/httputil"
	"net/url"
	"os"
	"sync/atomic"
)

func main() {
	u, _ := url.Parse(os.Args[1])
	p := httputil.NewSingleHostReverseProxy(u)
	p.FlushInterval = -1
	var n atomic.Int64
	http.ListenAndServe(os.Args[2], http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		c := n.Add(1)
		if c%50 == 1 || c < 20 {
			fmt.Fprintln(os.Stderr, c, r.Method, r.URL.String())
		}
		p.ServeHTTP(w, r)
	}))
}
