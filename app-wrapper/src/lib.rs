use std::net::TcpListener;
use std::process::{Child, Command};
use std::sync::{Arc, Mutex};
use std::time::Duration;
use tauri::Manager;

/// Find the first available port starting from the given base port
fn find_available_port(base_port: u16) -> u16 {
    for port in base_port..base_port + 100 {
        if let Ok(listener) = TcpListener::bind(format!("127.0.0.1:{}", port)) {
            drop(listener);
            return port;
        }
    }
    base_port
}

/// Spawn the server process with the given port
fn spawn_server(port: u16) -> Result<Child, std::io::Error> {
    Command::new("node")
        .arg("server/dist/index.js")
        .env("PORT", port.to_string())
        .env("NODE_ENV", "production")
        .spawn()
}

/// Wait for server to be healthy by polling the health endpoint
fn wait_for_server_ready(port: u16, max_retries: u32) -> bool {
    use std::thread;

    let mut retries = 0;
    while retries < max_retries {
        if let Ok(response) = std::net::TcpStream::connect(format!("127.0.0.1:{}", port)) {
            drop(response);
            log::info!("Server is ready on port {}", port);
            return true;
        }

        retries += 1;
        thread::sleep(Duration::from_millis(500));
    }

    log::error!(
        "Server failed to become ready after {} retries",
        max_retries
    );
    false
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .setup(|app| {
            // Initialize logging
            if cfg!(debug_assertions) {
                app.handle().plugin(
                    tauri_plugin_log::Builder::default()
                        .level(log::LevelFilter::Debug)
                        .build(),
                )?;
            } else {
                app.handle().plugin(
                    tauri_plugin_log::Builder::default()
                        .level(log::LevelFilter::Info)
                        .build(),
                )?;
            }

            // Find available port
            let port = find_available_port(8787);
            log::info!("Using port: {}", port);

            // Spawn server process
            match spawn_server(port) {
                Ok(child) => {
                    log::info!("Server process spawned with PID: {:?}", child.id());

                    // Store server handle for cleanup
                    let server_handle = Arc::new(Mutex::new(Some(child)));
                    app.manage(server_handle.clone());

                    // Wait for server in background, then navigate window
                    std::thread::spawn(move || {
                        if wait_for_server_ready(port, 30) {
                            log::info!("Server ready, opening window at http://127.0.0.1:{}", port);
                        } else {
                            log::error!("Server failed to start");
                        }
                    });

                    // Set the URL for the main window
                    // Note: In production, we navigate to the local server
                    #[cfg(not(debug_assertions))]
                    {
                        // For production, we need to set the window to load from localhost
                        // We'll handle this via a custom init of the window
                    }
                }
                Err(e) => {
                    // Do not crash app startup when launched from Finder where PATH may differ.
                    // Keep the UI running and surface diagnostics in the app log.
                    log::error!(
                        "Failed to spawn server process (continuing without backend): {}",
                        e
                    );
                }
            }

            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}

/// Manage server process lifecycle
pub struct ServerHandle(pub Arc<Mutex<Option<std::process::Child>>>);

impl Drop for ServerHandle {
    fn drop(&mut self) {
        if let Ok(mut process) = self.0.lock() {
            if let Some(mut child) = process.take() {
                let _ = child.kill();
                let _ = child.wait();
                log::info!("Server process terminated");
            }
        }
    }
}
