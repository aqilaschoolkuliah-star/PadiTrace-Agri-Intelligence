// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/**
 * PadiTrace: catatan HASH bukti, bukan penjamin kebenaran bahan pangan.
 * Status 'CommunityVerified' berarti disahkan komunitas, BUKAN hasil laboratorium.
 * Dokumen dan data identitas disimpan off-chain. Validator dipilih admin.
 */
contract PadiTrace {
    enum Status { Submitted, Reviewed, CommunityVerified, Disputed, Inconclusive }
    struct Batch { bytes32 originHash; bytes32 inspectionHash; bytes32 documentHash; uint64 producedAt; Status status; uint8 approvals; }

    address public admin;
    uint8 public threshold = 2;
    mapping(address => bool) public producers;
    mapping(address => bool) public inspectors;
    mapping(address => bool) public validators;
    mapping(bytes32 => Batch) public batches;
    mapping(bytes32 => mapping(address => bool)) public hasVoted;

    event BatchCreated(bytes32 indexed batchId, bytes32 originHash, uint64 producedAt);
    event InspectionRecorded(bytes32 indexed batchId, bytes32 inspectionHash, address indexed inspector);
    event VoteRecorded(bytes32 indexed batchId, address indexed validator, bool approve);
    event StatusChanged(bytes32 indexed batchId, uint8 status);
    event DistributionRecorded(bytes32 indexed batchId, bytes32 indexed movementHash, address indexed actor, uint64 recordedAt);
    event RolesUpdated(address indexed account, bool producer, bool inspector, bool validator);

    modifier onlyAdmin() { require(msg.sender == admin, "ADMIN_ONLY"); _; }
    modifier exists(bytes32 batchId) { require(batches[batchId].producedAt != 0, "UNKNOWN_BATCH"); _; }
    constructor() { admin = msg.sender; validators[msg.sender] = true; }

    function setRoles(address account, bool producer, bool inspector, bool validator) external onlyAdmin {
        require(account != address(0), "INVALID_ACCOUNT");
        producers[account] = producer;
        inspectors[account] = inspector;
        validators[account] = validator || account == admin;
        emit RolesUpdated(account, producers[account], inspectors[account], validators[account]);
    }
    function setThreshold(uint8 value) external onlyAdmin {
        require(value >= 2, "MIN_TWO_VALIDATORS");
        threshold = value;
    }
    function createBatch(bytes32 batchId, bytes32 originHash, bytes32 documentHash, uint64 producedAt) external {
        require(producers[msg.sender] || msg.sender == admin, "PRODUCER_ONLY");
        require(batchId != bytes32(0) && originHash != bytes32(0) && producedAt > 0 && batches[batchId].producedAt == 0, "INVALID_OR_DUPLICATE");
        batches[batchId] = Batch(originHash, bytes32(0), documentHash, producedAt, Status.Submitted, 0);
        emit BatchCreated(batchId, originHash, producedAt);
        emit StatusChanged(batchId, uint8(Status.Submitted));
    }
    function recordInspection(bytes32 batchId, bytes32 inspectionHash) external exists(batchId) {
        require(inspectors[msg.sender] || msg.sender == admin, "INSPECTOR_ONLY");
        require(inspectionHash != bytes32(0), "EMPTY_HASH");
        Batch storage b = batches[batchId];
        require(b.status == Status.Submitted, "INSPECTION_CLOSED");
        b.inspectionHash = inspectionHash;
        b.status = Status.Reviewed;
        emit InspectionRecorded(batchId, inspectionHash, msg.sender);
        emit StatusChanged(batchId, uint8(b.status));
    }
    function vote(bytes32 batchId, bool approve) external exists(batchId) {
        require(validators[msg.sender], "VALIDATOR_ONLY");
        Batch storage b = batches[batchId];
        require(b.status != Status.Disputed, "ACTIVE_DISPUTE");
        require(b.status == Status.Reviewed, "INSPECTION_REQUIRED");
        require(!hasVoted[batchId][msg.sender], "ALREADY_VOTED");
        hasVoted[batchId][msg.sender] = true;
        if (approve) { b.approvals += 1; if (b.approvals >= threshold) { b.status = Status.CommunityVerified; emit StatusChanged(batchId, uint8(b.status)); } }
        else { b.status = Status.Disputed; emit StatusChanged(batchId, uint8(b.status)); }
        emit VoteRecorded(batchId, msg.sender, approve);
    }
    function openDispute(bytes32 batchId) external exists(batchId) {
        require(validators[msg.sender] || msg.sender == admin, "NOT_AUTHORIZED");
        batches[batchId].status = Status.Disputed;
        emit StatusChanged(batchId, uint8(Status.Disputed));
    }
    /** 1=review kembali, 4=inkonklusif. Keputusan harus disertai dokumen off-chain. */
    function resolveDispute(bytes32 batchId, uint8 decision) external onlyAdmin exists(batchId) {
        require(batches[batchId].status == Status.Disputed, "NO_DISPUTE");
        require(decision == 1 || decision == 4, "INVALID_DECISION");
        batches[batchId].status = Status(decision);
        emit StatusChanged(batchId, decision);
    }
    /** Riwayat perpindahan hanya hash; rincian dan bukti disimpan di luar chain. */
    function recordDistribution(bytes32 batchId, bytes32 movementHash) external exists(batchId) {
        require(producers[msg.sender] || inspectors[msg.sender] || msg.sender == admin, "NOT_AUTHORIZED");
        require(movementHash != bytes32(0), "EMPTY_HASH");
        emit DistributionRecorded(batchId, movementHash, msg.sender, uint64(block.timestamp));
    }
}
